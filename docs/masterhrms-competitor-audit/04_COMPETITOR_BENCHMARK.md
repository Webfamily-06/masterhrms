# 04 — ENTERPRISE HRMS COMPETITOR BENCHMARK (20 PLATFORMS)

> **Evidence Integrity Standard:** Every competitor profile in this report was researched exclusively against official product documentation, public administrator help portals, official OpenAPI/developer portals, and public interactive product tours.
> - **Zero Fabricated Metrics:** Internal screens gated behind authenticated customer tenants or sales-led enterprise provisioning are explicitly marked `UNKNOWN / DEMO REQUIRED`. Exact internal form field counts, pixel dimensions, and undocumented DB validation rules are never invented.
> - **Cross-Reference:** Full machine-readable matrix is in `COMPETITOR_FEATURE_MATRIX.csv`, and all 220+ official documentation URLs are cataloged in `18_COMPETITOR_EVIDENCE_REGISTER.md`.

---

## 1. Executive Cross-Competitor Capability Matrix (All 20 Platforms)

| # | Platform | Segment | Self-Serve Trial | Multi-Entity Org | ATS | Onboarding | Attendance & Geo/Bio | Leave | Shift / WFM | Payroll Engine | India Statutory Payroll | PMS / OKR | LMS | Exit & F&F | Workflow Engine |
| ---: | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | **Keka HR** | India | Native | Native | Add-on/Partner | Native | Native | Native | Native | Native | **Native** | Native | Native | Native | Native |
| 2 | **Darwinbox** | India | Partial | Native | Native | Native | Native | Native | Native | Native | **Native** | Native | Native | Native | Native |
| 3 | **greytHR** | India | Native | Native | Add-on/Partner | Native | Native | Native | Native | Native | **Native** | Native | Add-on/Partner | Native | Partial |
| 4 | **Zoho People** | India | Native | Native | Add-on/Partner | Native | Native | Native | Native | Add-on/Partner | **Add-on/Partner** | Native | Native | Native | Native |
| 5 | **factoHR** | India | Native | Native | Native | Native | Native | Native | Native | Native | **Native** | Native | Native | Native | Native |
| 6 | **HROne** | India | Partial | Native | Native | Native | Native | Native | Native | Native | **Native** | Native | Add-on/Partner | Native | Native |
| 7 | **ZingHR** | India | Partial | Native | Native | Native | Native | Native | Native | Native | **Native** | Native | Native | Native | Native |
| 8 | **Pocket HRMS** | India | Partial | Native | Native | Native | Native | Native | Native | Native | **Native** | Native | Add-on/Partner | Native | Partial |
| 9 | **Zimyo** | India | Partial | Native | Native | Native | Native | Native | Native | Native | **Native** | Native | Native | Native | Native |
| 10 | **PeopleStrong** | India | Partial | Native | Native | Native | Native | Native | Native | Native | **Native** | Native | Native | Native | Native |
| 11 | **Workday HCM** | Global | Demo Req. | Native | Native | Native | Native | Native | Native | Partial | **Add-on/Partner** | Native | Native | Native | Native |
| 12 | **SAP SuccessFactors** | Global | Partial | Native | Native | Native | Native | Native | Native | Native | **Native** | Native | Native | Native | Native |
| 13 | **Oracle HCM Cloud (Oracle Fusion Cloud HCM)** | Global | Demo Req. | Native | Native | Native | Native | Native | Native | Native | **Native** | Native | Native | Native | Native |
| 14 | **BambooHR** | Global | Native | Partial | Native | Native | Native | Native | Partial | Partial | **Add-on/Partner** | Native | Add-on/Partner | Native | Partial |
| 15 | **Rippling** | Global | Demo Req. | Native | Native | Native | Native | Native | Native | Native | **Native** | Native | Native | Native | Native |
| 16 | **HiBob (Bob)** | Global | Partial | Native | Add-on/Partner | Native | Partial | Native | Add-on/Partner | Partial | **Add-on/Partner** | Native | Add-on/Partner | Native | Native |
| 17 | **Personio** | Global | Native | Native | Add-on/Partner | Native | Native | Native | Native | Partial | **No** | Add-on/Partner | Partial | Native | Native |
| 18 | **Deel** | Global | Native | Native | Native | Native | Native | Native | Native | Native | **Native** | Add-on/Partner | Add-on/Partner | Native | Native |
| 19 | **UKG Pro** | Global | Partial | Native | Native | Native | Native | Native | Native | Partial | **Add-on/Partner** | Native | Native | Native | Native |
| 20 | **Dayforce (Ceridian Dayforce)** | Global | Partial | Native | Native | Native | Native | Native | Native | Partial | **Add-on/Partner** | Native | Native | Native | Native |

---

## 2. Verified Competitor Patterns vs. Recommended Industry Practices

| Capability Domain | Verified Competitor Evidence (Official Docs) | Recommended Enterprise Practice for MasterHRMS |
| --- | --- | --- |
| **SaaS Trial & Onboarding** | **Keka, greytHR, Zoho People, factoHR, BambooHR, Personio, Deel** provide public self-serve signup with business email/mobile OTP and sample-data sandboxes (factoHR, greytHR); enterprise HCMs (**Darwinbox, Workday, SAP SF, Oracle, UKG, Dayforce**) gate provisioning behind sales/implementation consultants. | Re-enable self-serve trial signup (`POST /api/auth/register`) with work-email OTP, Cloudflare Turnstile enforcement, and an optional *"Load Sample Indian Company Data"* toggle while retaining Super Admin enterprise provisioning. |
| **Multi-Entity & Position Architecture** | **Darwinbox, PeopleStrong, Workday, SAP SF, Oracle HCM, Rippling, Deel** model multiple **Legal Entities** (each with distinct PAN, TAN, PF Establishment ID, ESIC Code, PT & LWF registrations), **Cost Centres**, and **Budgeted Positions** under one tenant. | Promote `LegalEntity`, `CostCentre`, `BusinessUnit`, and `Position` to first-class relational masters linked to `Employee`, `PayrollRun`, and `JobRequisition`. |
| **Attendance & Shift WFM** | **Keka, Darwinbox, greytHR, factoHR, ZingHR, Pocket HRMS, UKG Pro, Dayforce, Rippling** combine biometric ADMS/hardware clocks, GPS geofencing, AI selfie/liveness check-in, cross-midnight punch pairing, visual weekly/monthly **Shift Roster planners**, and payroll **Attendance Freeze/Lock dates**. | Pair MasterHRMS's strong ZKTeco ADMS + Selfie Kiosk foundation with a dedicated visual bulk Shift Roster matrix, automated cyclic shift rotation, and hard payroll cut-off attendance locks. |
| **Indian Payroll & Statutory Filings** | **Keka, greytHR, Darwinbox, Zoho Payroll India, factoHR, HROne, ZingHR, Pocket HRMS, SAP SF (`PY-IN`), Oracle Fusion India, Rippling, Deel** generate statutory-ready **EPFO ECR `.txt`**, **ESIC monthly upload**, **State PT/LWF schedules**, **NSDL e-TDS Form 24Q FVU (`.txt`/`.csi`)**, and **TRACES Form 16 Part A + Part B** digital signing, with effective-dated tax slabs. | Externalize all statutory rates/slabs into effective-dated DB tables (zero hardcoded fiscal constants) and implement NSDL Form 24Q FVU export + TRACES Form 16 Part A/B merger. |
| **Connected Banking & Accounting** | **greytHR PayNow** (ICICI/HSBC), **Zoho Payroll** (ICICI/HSBC/YES Bank), **Zimyo / Deel / Rippling** offer direct payout rails alongside bank NEFT/RTGS corporate batch files (HDFC, ICICI, Axis, SBI, Kotak) and balanced JV postings to TallyPrime, Zoho Books, QuickBooks, SAP, and NetSuite. | Maintain bank-specific NEFT/RTGS corporate formats while adding RazorpayX / connected-banking payout APIs and automated TallyPrime / Zoho Books / SAP journal voucher sync. |
| **Whistleblowing & POSH Confidentiality** | **HiBob (*Your Voice*), Personio (*Whistleblowing*), Deel** provide encrypted two-way anonymous reporting; Indian leaders (**Keka, Darwinbox, PeopleStrong, HROne**) isolate **POSH Internal Committee (IC)** cases from general HR/IT admins. | Enforce strict cryptographic & RBAC isolation on POSH cases so even Tenant/HR Admins outside the designated POSH Internal Committee cannot read confidential evidence. |

---

## 3. Part I — Indian HRMS Competitor Profiles (Platforms 1 to 10)

## Competitor 1: Keka HR

### 1. Official Product Documentation
- **Status:** `VERIFIED - NATIVE`
- **Domains & Portals:**
  - Marketing & Product Pages: `https://www.keka.com`
  - Public Help Center / Knowledge Base: `https://help.keka.com/hc/en-us`
  - Public Developer & REST API Portal: `https://developers.keka.com`
  - Self-Serve Registration Portal: `https://signup.keka.com/` (`https://www.keka.com/signup`)

### 2. Registration Process
- **Status:** `VERIFIED - NATIVE`
- **Model:** Hybrid self-serve **7-day free trial** via `signup.keka.com` plus optional live guided demo booking and modular self-paced video tours.
- **Documented Signup Fields:** Work Email, First Name / Last Name, Mobile/Phone Number, Company Name, Company Size (employee headcount bracket), and Password/OTP verification. Exact post-verification internal onboarding screen count and field-level regex validation rules inside the authenticated trial workspace are `UNKNOWN / DEMO REQUIRED`.

### 3. Company Onboarding
- **Status:** `VERIFIED - NATIVE`
- **Documented Flow:** Initial setup operates via **Keka Setup > Core HR Setup > Organisation Setup**, guiding administrators through adding Legal Entities, defining Single vs. Multiple Business Units, creating physical Locations, configuring Pay Groups (`Payroll > Settings > Pay Groups`), and uploading master data via Excel templates (`Data Imports`). Exact step count of any first-login welcome modal inside an active trial tenant is `UNKNOWN / DEMO REQUIRED`.

### 4. Tenant Configuration
- **Status:** `VERIFIED - NATIVE`
- **Subdomain & Branding:** Each tenant is provisioned on `<company>.keka.com`. Under **Global Settings > General > Org Info**, admins configure company logo (officially documented constraints: max `100 px × 60 px`, PNG/JPG/JPEG/BMP, up to `20 MB`) and login background image.
- **Localization & Currency:** Work-location-specific timezones (defaulting to UTC if unassigned; used for attendance and exit access cutoffs) and multi-currency conversion tables (**Org > Expenses & Travel > Policies & Settings > Currency Conversions**) with manual or automatic exchange rates.
- **RBAC:** **Global Settings > Roles & Permissions** separates *User Roles* (Global Admin, HR Manager, Payroll Admin, custom roles) and *Implicit Roles* (Reporting Manager, Department Head, Business Head) with **Employee-Based Privilege Scoping** restricting admins by Legal Entity, Business Unit, Location, or Department.

### 5. Organization Setup
- **Status:** `VERIFIED - NATIVE`
- **Hierarchy & Entities:** Supports multi-entity **Legal Entities** (with distinct statutory establishment IDs), **Business Units**, nested **Departments**, **Locations** (branches/remote sites), **Job Titles/Designations**, **Pay Grades/Bands**, and **Cost Centers** (`Org > Org Structure > Cost Center` with Name, Code, Description, and Group Email).
- **Org Chart:** Interactive visual **Org Chart / Storyboard** under the **Org** module mapping reporting lines and department trees.

### 6. Employee Creation
- **Status:** `VERIFIED - NATIVE`
- **Add Employee Wizard:** Sequential wizard capturing Basic & Personal Details, Job & Work Details (designation, department, location, reporting manager, probation/notice policy, attendance capture scheme), and Financial/Compensation Details (pay group, salary structure, bank details). Exact total input field count per wizard step is `UNKNOWN / DEMO REQUIRED` (customizable per tenant).
- **Bulk Import:** Excel template downloads and uploads under **Org / Data Imports** for bulk employee creation, preboarding-to-employee conversion, job details, statutory info, and bank info.

### 7. Employee Profile
- **Status:** `VERIFIED - NATIVE`
- **Sections & Tabs:** Structured across Summary/About, **Job** (organization, reporting, position history, assets), **Time** (attendance, shifts, leave balances), **Finances** (compensation summary, salary revisions, statutory IDs: UAN/PF/ESI/PAN, bank account/IFSC, tax declarations), **Documents**, and **Performance**.
- **Document Management:** Supports individual document folders plus **Bulk Import Employee Documents** (`Org > Quicklinks > Bulk Import Employee Documents`) accepting `.zip` archives structured either as a flat file list or categorized subfolders (e.g., Aadhaar, PAN, Certificates).

### 8. Recruitment
- **Status:** `VERIFIED - ADDON/INTEGRATION`
- **Capability:** Delivered via **Keka Hire** (first-party Applicant Tracking System offered as an add-on/modular suite). Covers job requisitions with approval workflows, customizable branded career portals, one-click job board/referral publishing, AI resume parsing (PDF/Word) and candidate scoring, interview scheduling and scorecards, and digital offer letter generation with eSign.

### 9. Preboarding
- **Status:** `VERIFIED - NATIVE`
- **Candidate Portal:** Triggered post-offer from Keka Hire / Onboarding, providing candidates pre-Day-1 login to a **Candidate Portal** with structured task templates. Candidates upload KYC/educational/prior-employment documents and enter personal/bank data. Completed tasks lock automatically until reviewed by users holding the *Verify Candidate Documents* privilege.

### 10. Onboarding
- **Status:** `VERIFIED - NATIVE`
- **Workflows & Probation:** Day-1 and first-week onboarding checklists across HR, IT (workstation/email/asset tagging), and managers; welcome communications; policy/letter e-signing (via DocuSign/templates); and **Onboarding and Probation** automation supporting milestone-based probation evaluations, automated manager feedback forms before probation end dates, extensions, and confirmation workflows.

### 11. Attendance
- **Status:** `VERIFIED - NATIVE`
- **Capture & Controls:** Configurable **Capture Schemes** supporting physical biometric device sync (device health & log mapping), web clock-in, mobile GPS **geo-fencing** and **geo-tracking** (including interval-based *Continuous Location Punches*), mobile **selfie & facial validation**, missing-punch/late **Attendance Regularisation** (single and bulk approval with past-date cutoff rules), and payroll-cycle attendance locking/LOP sync.

### 12. Leave
- **Status:** `VERIFIED - NATIVE`
- **Policies:** Custom leave plans and types; monthly/quarterly/half-yearly/annual or upfront **accruals** (with LOP and probation prorating); year-end processing with **carry-forward** caps and auto-lapse; formula-based **Leave Encashment** (`Payroll > Settings > Leave Encashment`) linked to F&F or year-end payroll; **Optional/Restricted Holidays**; and configurable **Sandwich** and leave-clubbing rules.

### 13. Shift Management
- **Status:** `VERIFIED - NATIVE`
- **Rostering & OT:** Shift master (grace periods, half-day thresholds, break rules), automated **shift rotation** and weekly/monthly **roster planning**, **night / cross-midnight shifts** (first-punch/last-punch mapping across calendar dates), **Overtime (OT)** calculation with multi-level OT approval chains, and **Compensatory Off (Comp-Off)** credit request (`Me > Leave > Request Credit for Compensatory Off`) and manager award workflows.

### 14. Payroll
- **Status:** `VERIFIED - NATIVE`
- **Execution Engine:** Pay-group-based **Salary Structures & CTC breakup**, guided multi-step **Payroll Run Preview** (reviewing Leave/Attendance, LOP adjustments, salaries on hold, overrides), automated backdated revision **Arrears** (`Include this component in arrears calculation` with month-by-month breakup), **Loans & Advances** EMI deductions, **Reimbursements** & ad-hoc payments/deductions, **Payroll Lock** (with controlled rollback), and **Full & Final (F&F) Settlement** (regular or off-cycle).

### 15. Statutory Compliance (India)
- **Status:** `VERIFIED - NATIVE`
- **Coverage:** Configured per Pay Group (`Payroll > Settings > Pay Groups > Configure > Filing Details`):
  - **EPF & EPS:** 12% split across EPF/EPS, wage ceiling options, EDLI/admin charges, monthly ECR file generation (`VERIFIED - NATIVE`).
  - **ESI:** Wage threshold eligibility, employer/employee split, arrears ESI, monthly ESIC ECR (`VERIFIED - NATIVE`).
  - **State PT:** Multi-state slabs and monthly/half-yearly deduction cycles (`VERIFIED - NATIVE`).
  - **TDS (Old vs. New Tax Regime):** Dynamic regime switch, declarations, POI verification, monthly Section 192 TDS calculation (`VERIFIED - NATIVE`).
  - **Form 16 & Form 24Q:** Quarterly Form 24Q (Annexure I & Q4 Annexure II) and TRACES-integrated Form 16 Part A & Part B distribution (`VERIFIED - NATIVE`).
  - **Gratuity, Bonus, LWF:** Payment of Gratuity Act calculation in F&F, Payment of Bonus Act payouts, state-wise LWF (`VERIFIED - NATIVE`).
  - **Minimum Wages:** Structural wage-floor alignment guidance under Minimum Wages Act / Code on Wages (`PARTIAL` — automated real-time state-gazette blocking inside authenticated UI is `UNKNOWN / DEMO REQUIRED`).

### 16. Performance Management
- **Status:** `VERIFIED - NATIVE`
- **Capabilities:** Cascading **Goals & OKRs**, continuous feedback & praise, **360-degree reviews** (self with AI writing assist, manager with rating-discrepancy flags, anonymous peer reviews), configurable appraisal cycles, **Bell Curve & 9-Box Grid Calibration** (`Post Review Analysis > Calibration` + bulk Excel rating calibration), appraisal-linked salary increments, and templated **Performance Improvement Plans (PIP)** with multi-level initiation approvals, task validators, and employee acknowledgement.

### 17. Learning Management
- **Status:** `VERIFIED - NATIVE`
- **Keka Learn:** Native embedded LMS supporting rich-text/document/video courses (with minimum watch-time enforcement), quizzes/assessments, **SCORM/xAPI** `.zip` package imports, live virtual trainings (Zoom, Google Meet, MS Teams), and external **Udemy Business** auto-enrollment sync.

### 18. Employee Self-Service (ESS)
- **Status:** `VERIFIED - NATIVE`
- **Web & Mobile App:** iOS and Android mobile apps + web portal (`Me` workspace) covering mobile attendance (GPS/selfie), leave & comp-off requests, shift view, payslip & tax worksheet downloads, Old/New tax regime selection, **Proof of Investment (POI)** uploads, expense claims, goals/PIP acknowledgements, and integrated **HR/IT/Finance Helpdesk** ticketing.

### 19. Employee Exit
- **Status:** `VERIFIED - NATIVE`
- **Offboarding Lifecycle:** Employee self-resignation (`Actions > Resign From Job`) or admin/manager-initiated exit; policy-driven **Notice Period** (`Org > Exits > Settings > Notice Period`) with LWD calculation, buyout/shortfall adjustments; three-stage tracking (**Under Review**, **Exits in Progress**, **Exited Employees**); multi-department **clearance checklists** (IT assets, Finance, HR); **Exit Surveys**; F&F linkage; and **Relieving / Experience Letter** generation.

### 20. Reports
- **Status:** `VERIFIED - NATIVE`
- **Analytics & Exports:** Pre-built module reports (Core HR, Attendance, Leave, Payroll, Statutory, F&F, Exit Surveys), drag-and-drop cross-module **Custom Report Builder (CRB)**, **Scheduled Reports** delivered via email or SFTP, and Excel/CSV/PDF exports.

### 21. Integrations
- **Status:** `PARTIAL`
- **Supported Natively / Marketplace:** Accounting/ERP connectors and JV syncs (**Tally, Zoho Books, QuickBooks, SAP, NetSuite**); **SSO & SCIM** (**Microsoft Entra ID / Azure AD, Okta, OneLogin, JumpCloud**); **DocuSign** eSign & marketplace KYC/BGV (**SpringVerify, OnGrid** for Aadhaar/PAN verification); **Slack & Microsoft Teams** notifications; public OAuth 2.0 **REST API** (`developers.keka.com`); and event-driven **Webhooks** (`Settings > Communications > Event Triggers` with `/webhook-logs`).
- **Documented Gaps (`PARTIAL`):** Per Keka's official Help Center, Keka **does not execute direct API-based corporate bank payouts**—it generates bank-formatted Salary Transfer files (ICICI, HDFC, Axis NEFT/RTGS) for manual corporate bank portal upload. Native conversational WhatsApp bot workflows are not documented as built-in (requiring webhooks/third-party middleware).

### 22. Workflow Automation
- **Status:** `VERIFIED - NATIVE`
- **Engine:** Sequential and parallel multi-stage approval chains across Core HR, Leave, Overtime, Expenses, Requisitions, PIPs, and Exits; role/attribute conditional routing; automated email/push reminders; and **SLA timers with automatic task escalation/rerouting** (in both approval workflows and Helpdesk tickets).

---

## Competitor 2: Darwinbox

### 1. Official Product Documentation
- **Status:** `PARTIAL`
- **Domains & Portals:**
  - Corporate & Product Suite Pages: `https://darwinbox.com` (`darwinbox.com/products/...`)
  - Public Click-Through Interactive Demos: `https://darwinbox.com/resources/interactive-demos`
  - Developer API Reference Landing: `https://api-docs.darwinbox.com/` (plus public Postman documentation collections)
  - **Access Note:** Full step-by-step administrator SOPs, tenant knowledge bases, and complete API dataset keys are gated behind authenticated enterprise customer portals (`https://<subdomain>.darwinbox.com` / `.in`). Internal screen-level specifications not published publicly are marked `UNKNOWN / DEMO REQUIRED`.

### 2. Registration Process
- **Status:** `PARTIAL`
- **Model:** **Enterprise demo-gated sales onboarding** (`Schedule a Demo` / `Request a Quote` on `darwinbox.com`), supplemented by ungated click-through **Interactive Product Tours**. Open self-serve free-trial tenant provisioning is **not offered**.
- **Documented Demo Form Fields:** Work Email, Name, Company Name, Headcount/Employee Size, Country, Phone Number, and Job Title on lead forms; internal tenant provisioning screen fields are `UNKNOWN / DEMO REQUIRED`.

### 3. Company Onboarding
- **Status:** `UNKNOWN / DEMO REQUIRED`
- **Notes:** Enterprise tenant provisioning and initial company setup are executed via Darwinbox implementation consultants / partner methodology rather than a public self-serve wizard. Internal implementation wizard steps are `UNKNOWN / DEMO REQUIRED`.

### 4. Tenant Configuration
- **Status:** `VERIFIED - NATIVE`
- **Architecture:** Dedicated regional subdomains (`<tenant>.darwinbox.com` or `<tenant>.darwinbox.in`), custom enterprise branding, strict **Role-Based Access Control (RBAC)** scoped across entities/geographies/roles, multi-currency support, and multi-language localization (English, Arabic, French, Bahasa Indonesia, Vietnamese, etc., across 130+ countries). Detailed admin UI field layouts are `UNKNOWN / DEMO REQUIRED`.

### 5. Organization Setup
- **Status:** `VERIFIED - NATIVE`
- **Enterprise Org Modeling:** Multi-entity / group-company management under a single tenant; concurrent hierarchies (direct & dotted-line functional reporting, Business Units, Departments/Sub-departments, Locations, Grades/Bands, Designations, **Position & Job-based management** for FTEs/contractors/concurrent roles, and **Cost Centers**); dynamic **Org Chart**; and an **Org Restructuring Sandbox** to model cost/policy impacts and route org changes through multi-level approvals before publishing live.

### 6. Employee Creation
- **Status:** `VERIFIED - NATIVE`
- **Creation Modes:** Supports individual employee creation, automated conversion from Recruitment/Preboarding, bulk high-volume frontline onboarding imports, and programmatic `POST` creation via Employee Master REST APIs. Exact internal UI wizard step count and mandatory field count are `UNKNOWN / DEMO REQUIRED`.

### 7. Employee Profile
- **Status:** `VERIFIED - NATIVE`
- **360-Degree Master Record:** Effective-dated lifecycle records spanning personal info, career/assignment history, compensation & promotions, statutory & bank records, digital document vault, allocated assets, **skills & competency matrices**, and no-code custom fields. Exact default tab count inside an authenticated tenant is `UNKNOWN / DEMO REQUIRED`.

### 8. Recruitment
- **Status:** `VERIFIED - NATIVE`
- **Talent Acquisition Suite (`darwinbox.com/products/recruitment`):** Native enterprise ATS covering manpower requisitions & budget approvals, branded career sites, AI-driven CV parsing and candidate stack-ranking, automated interview scheduling & hiring manager scorecards, and digital offer letter generation/approval workflows (including bulk frontline hiring).

### 9. Preboarding
- **Status:** `VERIFIED - NATIVE`
- **Candidate Portal:** Personalized pre-Day-1 candidate portal for digital offer acceptance, pre-joining engagement packets, background verification triggers, personal/statutory form entry, and document uploads prior to Date of Joining.

### 10. Onboarding
- **Status:** `VERIFIED - NATIVE`
- **Day-1 & Probation:** Role-specific onboarding workflows, cross-functional IT/Admin/Facilities asset and provisioning tasks, digital policy sign-offs and e-signatures (DocuSign / Aadhaar eSign integrations), bulk frontline onboarding, and automated **probation evaluation & confirmation workflows**.

### 11. Attendance
- **Status:** `VERIFIED - NATIVE`
- **Time & Attendance (`darwinbox.com/products/time-and-attendance`):** Biometric device integration, web & mobile check-ins, **geo-tagging & geo-fencing** for field/multi-site staff, touchless **AI facial recognition** (anti-proxy mobile/kiosk check-in), attendance regularisation workflows, missing-punch alerts, and cutoff locks synced to payroll.

### 12. Leave
- **Status:** `VERIFIED - NATIVE`
- **Policy Engine:** Granular attribute-based leave types, automated periodic accruals, carry-forward & lapse caps, leave encashment synced to payroll/F&F, location/shift-specific holiday & optional holiday calendars, and configurable **sandwich & leave-clubbing rules**.

### 13. Shift Management
- **Status:** `VERIFIED - NATIVE`
- **Workforce Scheduling:** Flexible shift master, rotational **shift rosters**, multi-timezone & **night/cross-midnight shift** handling with shift allowances, custom weekly-off patterns, overtime calculation, and automated/approval-based **Compensatory Off (Comp-Off)** tracking with validity windows.

### 14. Payroll
- **Status:** `VERIFIED - NATIVE`
- **India Payroll (`darwinbox.com/products/payroll/payroll-for-india`):** Native payroll engine built around Darwinbox's **RIVeR Framework** (*Review, Initiate, Verify & e-approve, Release & Report*) supporting multi-entity pay groups, configurable CTC/salary structures, delta & variance verification runs, payroll lock & maker-checker e-approvals, retrospective **arrears**, loans/advances, travel & expense **reimbursements**, and automated **Full & Final (F&F) settlement**.

### 15. Statutory Compliance (India)
- **Status:** `VERIFIED - NATIVE`
- **Coverage:** Native multi-state Indian statutory engine covering **EPF/EPFO & EPS**, **ESIC**, multi-state **Professional Tax (PT)**, **Labour Welfare Fund (LWF)**, **TDS** (Old vs. New Tax Regime, 80C/HRA/LTA declarations & POI verification, NPS), **Form 16**, **Form 24Q**, Form 12B, **Gratuity**, and **Statutory Bonus**, with Labour Code readiness tracking. Detailed public documentation on automated **Minimum Wages** state-gazette validation rules is `UNKNOWN / DEMO REQUIRED`.

### 16. Performance Management
- **Status:** `VERIFIED - NATIVE`
- **Talent Management:** Top-down and bottom-up **OKRs, KRAs & KPIs**, continuous feedback & check-ins, **360-degree multi-rater reviews**, configurable annual/quarterly/milestone appraisal cycles, **Bell Curve normalization & calibration**, direct linkage to compensation increments/promotions, and **Performance Improvement Plans (PIP)**.

### 17. Learning Management
- **Status:** `VERIFIED - NATIVE`
- **Native LMS & Partner Ecosystem:** Integrated Darwinbox LMS supporting role-based learning paths, self-paced e-learning & video courses, Instructor-Led Training (ILT) nominations & calendars, assessments/certifications linked to competency gaps, plus pre-built connectors for external enterprise LMS content providers.

### 18. Employee Self-Service (ESS)
- **Status:** `VERIFIED - NATIVE`
- **Mobile-First ESS & AI Super-Agent:** Native iOS/Android mobile apps, web ESS, and **"Darwin" conversational AI assistant** covering attendance punches, leave, payslips, tax declarations & POI uploads, travel/expense claims, org directory, and native **Employee Helpdesk** (`darwinbox.com/products/employee-helpdesk`) with knowledge base and SLA-tracked ticketing.

### 19. Employee Exit
- **Status:** `VERIFIED - NATIVE`
- **Separation Lifecycle:** Self-service resignation & manager-initiated separation, automated notice period & buyout/shortfall computation, parallel multi-department clearance checklists (IT assets, Finance, Admin, Manager), exit interviews, native F&F settlement calculation, and automated **relieving & experience letter** generation.

### 20. Reports
- **Status:** `VERIFIED - NATIVE`
- **People Analytics:** Pre-built operational/statutory reports, AI/ML predictive attrition & workforce dashboards, cross-module ad-hoc **Custom Report Builder**, scheduled report distribution, and Excel/CSV/PDF/SFTP exports.

### 21. Integrations
- **Status:** `VERIFIED - NATIVE`
- **Darwinbox Studio / Amplify (`darwinbox.com/innovations/extensibility`):**
  - **ERP & Accounting:** **SAP, Tally**, Oracle, NetSuite (via APIs or encrypted PGP/AES-256 SFTP JV exports); Zoho Books/QuickBooks via custom API/connector middleware.
  - **Banking & eSign:** Multi-bank disbursement files & banking connectors; **DocuSign** and **Aadhaar eSign** digital document execution.
  - **Identity & APIs:** **SAML 2.0 SSO** (Entra ID, Okta, ADFS, OneLogin, Google); **250+ REST & GraphQL APIs** (`api-docs.darwinbox.com` supporting OAuth 2.0 / Basic Auth + `api_key` / SHA-512 hash); and **Webhooks**.
  - **Collaboration:** Actionable **WhatsApp for Business** bot, native **Microsoft Teams** app (130+ HR actions in-flow), and **Slack** bot.

### 22. Workflow Automation
- **Status:** `VERIFIED - NATIVE`
- **Drag-and-Drop Engine:** No-code multi-stage sequential/parallel approval chains across lifecycle events, dynamic attribute-based conditional routing, automated nudges/reminders, and **SLA tracking with auto-escalation**.

---

## Competitor 3: greytHR

### 1. Official Product Documentation
- **Status:** `VERIFIED - NATIVE`
- **Domains & Portals:**
  - Corporate & Feature Pages: `https://www.greythr.com`
  - Public Knowledge Base & Admin Guides: `https://knowledge.greythr.com` and `https://www.greythr.com/help-admin/`
  - Product Release Notes: `https://product-updates.greythr.com`
  - Public REST API Developer Portal: `https://api-docs.greythr.com/`

### 2. Registration Process
- **Status:** `VERIFIED - NATIVE`
- **Model:** Self-serve **7-day full-featured free trial** at `https://www.greythr.com/signup/` with **no credit card required** (plus optional Starter/Essential/Growth/Enterprise commercial tiers).
- **Documented Signup Fields:** Work Email ID / Phone Number, Company Name, Employee Headcount range, Location/Country, and Password/OTP verification. Exact post-OTP onboarding modal field count is `UNKNOWN / DEMO REQUIRED`.

### 3. Company Onboarding
- **Status:** `VERIFIED - NATIVE`
- **Guided Setup:** First-time administrators configure company master parameters under **System Settings** (company profile, statutory IDs, locations, departments, grades, leave/attendance policies, salary structure templates) and populate workforce records via **Employee > Admin > Excel Import**.

### 4. Tenant Configuration
- **Status:** `VERIFIED - NATIVE`
- **Subdomain & Multi-Company Branding:** Dedicated `<subdomain>.greythr.com` tenant URL. Under **Settings > System Settings > General > Multi Company Info**, admins upload per-entity company logos, addresses, and statutory/IT filing identifiers.
- **RBAC & Localization:** Granular module-level Read/Write permissions under **Settings > User Administration > User > User Roles** (plus scoped **API Users** under `My Account > API Users`), ESS field visibility controls (`Employee Directory Config`), and regional compliance localization (India, Middle East/GCC, SEA).

### 5. Organization Setup
- **Status:** `VERIFIED - NATIVE`
- **Master Taxonomy:** Multi-company **Legal Entities** (`Multi Company Info` + `Employee Position` categories), **Locations** (mapped to GPS coordinates for geo-fencing), **Departments**, **Designations**, **Grades**, and **Cost Centers** (with full effective-dated position history tracking).
- **Org Chart:** Interactive drag-and-drop **Organization Chart** (`Employee > Main > Organization Chart`) with manager reassignment, hierarchy changelog history, search, and PDF/PNG export.

### 6. Employee Creation
- **Status:** `VERIFIED - NATIVE`
- **Individual & Bulk Creation:** Guided **Add Employee** form (capturing basic profile, joining/position details, statutory IDs, payment/bank info, and workflow approval options) plus **3-step Excel Importer** (`Employee > Admin > Excel Import`: Step 1 Select Importer Type & Download Sample $\rightarrow$ Step 2 Field Mapping $\rightarrow$ Step 3 Validate & Import). Exact total input field count across all optional sections is `UNKNOWN / DEMO REQUIRED`.

### 7. Employee Profile
- **Status:** `VERIFIED - NATIVE`
- **Profile Repository:** Comprehensive tabs covering Personal & Family/Nomination information, Position/Organization history, Bank/Payment mode, Statutory IDs (UAN, PF, ESI, PAN, Aadhaar seeding), Assets, Previous Employment, and Education.
- **Bulk Documents:** **Employee > Admin > Bulk Document Upload** accepts `.zip` archives mapped to configurable document categories and published selectively to ESS.

### 8. Recruitment
- **Status:** `VERIFIED - ADDON/INTEGRATION`
- **greytHR Recruit:** First-party ATS offered as a paid add-on (`₹2,500/recruiter/month` across core plans; `greythr.com/help-admin/recruit/recruitment-software-greythr/`). Includes job requisitions, multi-channel career page & job board aggregation, resume parsing, AI skill-matching, **Lisa** AI pre-screening bot, Outlook/Gmail interview scheduling, structured scorecards, offer management, and one-click handoff to Core HR.

### 9. Preboarding
- **Status:** `VERIFIED - NATIVE`
- **Pre-Day-1 Collection:** Digital offer/appointment letter issuance with eSign, pre-joining candidate self-service data entry and statutory/KYC document upload (PAN, Aadhaar, Form 11, Form 2, Form F), and advance IT/workstation/asset notifications.

### 10. Onboarding
- **Status:** `VERIFIED - NATIVE`
- **Checklists & Probation:** Configurable New Hire & Document Checklists, dedicated **Letter Module** (`System Settings > Letter`) with PFX digital signatures and authorized signatories, 30-60-90 day ramp check-ins, and **probation review & confirmation letter workflows**.

### 11. Attendance
- **Status:** `VERIFIED - NATIVE`
- **Multi-Modal Capture:** Hardware biometric sync, web sign-in, mobile GPS **GeoMark+ geo-fencing & geo-tracking**, mobile selfie punch, **greytHR Visage** touchless AI facial recognition kiosk app, ESS **Attendance Regularisation** for missed punches, daily automated swipe processing, **Attendance Muster**, and pre-payroll **Attendance Lock**.

### 12. Leave
- **Status:** `VERIFIED - NATIVE`
- **50+ Policy Parameters:** Custom leave types, monthly/quarterly/annual & prorated **accruals**, year-end **carry-forward** caps and lapses, configurable **Leave Encashment** (fixed days or % of balance synced to payroll/F&F), **Restricted/Optional Holidays** selection via ESS, and native **Sandwich** and **Leave Clubbing** rules (e.g., SL+EL restrictions).

### 13. Shift Management
- **Status:** `VERIFIED - NATIVE`
- **Shifts, Rosters & OT:** Fixed, flexi, split, and rotating shifts (`System Settings > Attendance > Shift`), automated **shift rotation plans** and **auto-shift detection**, **night / cross-midnight shift** In/Out margin mapping, automated **Overtime** policies flowing to payroll, and **Compensatory Off (Comp-Off)** rules by day type (Work Day, Rest Day, Holiday) with expiry windows.

### 14. Payroll
- **Status:** `VERIFIED - NATIVE`
- **End-to-End Payroll Engine:** Formula-driven **Salary Structures & CTC** breakdowns, automated LOP/OT/leave sync, retroactive **Arrears**, **Loans & Salary Advances** EMI tracking, **Reimbursements / FBP** claims, **Preview Runs & Difference/Reconciliation Reports**, **Payroll Lock/Freeze**, payslip publishing, and lockable **Full & Final (F&F) Settlement**.

### 15. Statutory Compliance (India)
- **Status:** `VERIFIED - NATIVE`
- **Deep India Statutory Suite:**
  - **EPF & EPS:** 12% EPF/EPS splits, wage ceilings, ECR generation, PF Forms 5, 10, 12A, 6A (`VERIFIED - NATIVE`).
  - **ESI:** Threshold tracking, employer/employee contributions, monthly ESIC challans & Form 7 (`VERIFIED - NATIVE`).
  - **State PT & LWF:** Multi-state PT slabs/filings and state-wise LWF periodicity (`VERIFIED - NATIVE`).
  - **TDS, Form 16 & Form 24Q:** Old vs. New Tax Regime declarations, centralized **POI (Proof of Investment)** admin review console, FVU-validated quarterly **Form 24Q** (Annexure I & II with CSI integration), and **Form 16 (Part A & B)** digital signing/distribution (`VERIFIED - NATIVE`).
  - **Gratuity & Bonus:** Payment of Gratuity Act & Payment of Bonus Act computations (`VERIFIED - NATIVE`).
  - **Minimum Wages:** Wage-code & statutory floor compliance guidance/slab structuring (`PARTIAL` — automated real-time state-gazette hard blocking inside UI is `UNKNOWN / DEMO REQUIRED`).

### 16. Performance Management
- **Status:** `VERIFIED - NATIVE`
- **PMS Module:** Performance periods, **Goal Plans (KRAs)** with milestone weightages and **Reviews (KPIs)**, OKR tracking, continuous check-ins, **360-degree multi-rater feedback**, **Bell Curve Calibration** for rating normalization, compensation revision linkage, and **Performance Improvement Plans (PIP)**.

### 17. Learning Management
- **Status:** `VERIFIED - ADDON/INTEGRATION`
- **Marketplace LMS Model:** greytHR does **not** bundle a native corporate course-authoring LMS inside core HR; instead, customer L&D is delivered via pre-integrated apps on the **greytHR Unite Marketplace**—most notably **VioletLMS** (with seamless SSO, learning pathways, assessments, and gamification). *(Note: `greytHR Academy` is an external certification portal for HR professionals/students, not an internal tenant LMS.)*

### 18. Employee Self-Service (ESS)
- **Status:** `VERIFIED - NATIVE`
- **Web & Mobile ESS:** Android/iOS mobile app + web ESS covering GeoMark+/face-recognition punches, leave & regularisation applications, payslip & Form 16 downloads, IT declarations & **POI uploads**, expense claims, letter requests, and multi-category **HR Helpdesk** ticketing.

### 19. Employee Exit
- **Status:** `VERIFIED - NATIVE`
- **Separation Module:** ESS resignation submission & withdrawal/LWD modification requests, up to 5-level **Resignation Workflow**, automatic notice period & shortfall calculation, multi-department exit clearance checklists, exit interviews, locked **F&F settlement**, and **Relieving & Experience Letter** generation (`Employee > Admin > Generate Letter`) published to ESS.

### 20. Reports
- **Status:** `VERIFIED - NATIVE`
- **Reporting & Query Builder:** Hundreds of standard payroll, statutory, reconciliation, attendance, and MIS reports; native ad-hoc **Query Builder** (`Reports > Query Builder`) with public/private report sharing; scheduled report runs; and Excel/CSV/PDF exports.

### 21. Integrations
- **Status:** `PARTIAL`
- **Supported Natively / Unite Marketplace:** One-click API/SFTP **Tally Payroll JV Integration**; direct in-app connected-banking salary payouts (**greytHR PayNow** with **ICICI Bank** and **HSBC**); **Aadhaar eSign** & PFX digital signatures; **SAML 2.0 SSO**; OAuth 2.0 **V2 REST API** (`api-docs.greythr.com`); WhatsApp alert touchpoints; and 25+ apps on **greytHR Unite Marketplace**.
- **Documented Gaps (`PARTIAL`):** Zoho Books / QuickBooks / SAP require file export or middleware rather than native one-click sync; native interactive Slack/MS Teams bots and self-serve arbitrary webhook builders are limited compared to Zoho People and Darwinbox (often relying on Unite Marketplace partners or API polling).

### 22. Workflow Automation
- **Status:** `PARTIAL`
- **Workflow Levels (`Workflow > Setup > Workflow Levels`):** Supports configurable 1-to-5 level reviewer chains (Reporting Manager, Dept Head, Admin) across Leave, Regularisation, Loans, Resignation, Employee Creation, Helpdesk, and custom **Request Hub** workflows, including **Email-Based Approvals** (`Accept & Forward, Accept, Reject, Override`). Advanced multi-branch visual canvas routing and universal SLA timer auto-escalations across all modules are less extensive than Darwinbox/Zoho People (`PARTIAL`).

---

## Competitor 4: Zoho People (with Zoho Payroll India & Zoho Recruit Ecosystem)

### 1. Official Product Documentation
- **Status:** `VERIFIED - NATIVE`
- **Domains & Portals:**
  - Product Pages: `https://www.zoho.com/people/` and `https://www.zoho.com/in/payroll/`
  - Public Administrator & User Knowledge Base: `https://help.zoho.com/portal/en/kb/people`
  - Public REST API Documentation: `https://www.zoho.com/people/api/overview.html`
  - Self-Serve Trial Signup: `https://www.zoho.com/people/signup.html`

### 2. Registration Process
- **Status:** `VERIFIED - NATIVE`
- **Model:** Fully self-serve **30-day free trial** (`zoho.com/people/signup.html`) granting instant access to test Enterprise-grade features without sales gating.
- **Documented Signup Fields:** Name (mandatory), Email Address (mandatory), Password (mandatory), Country/Region dropdown (mandatory), and CAPTCHA verification, followed immediately by Company Name, Timezone, and Portal Subdomain (`people.zoho.com/<company>`).

### 3. Company Onboarding
- **Status:** `VERIFIED - NATIVE`
- **First-Run Admin Flow:** The registering user becomes **Super Admin** and configures **Settings > Organization Setup** (Single-Entity vs. Multi-Entity architecture, locations, departments, designations, holiday calendars, and CSV/XLS bulk imports for master data and employees).

### 4. Tenant Configuration
- **Status:** `VERIFIED - NATIVE`
- **Custom Domain & Rebranding:** Supports both `people.zoho.com/<org>` and full custom domain mapping (`https://hr.<yourdomain>.com`) via DNS TXT/CNAME verification under **Settings > Manage Accounts > Organization Setup > Domains and Rebranding**, custom corporate logo, and branded sender email addresses.
- **RBAC & Localization:** Record-level, field-level, tabular-section, and import/export permissions (*My Data, Reportee Data, All Data*); UI & field **Localization** (`Operations > Data Administration > Localization`) across multiple languages; and org-level + user-level **Timezone** preferences.

### 5. Organization Setup
- **Status:** `VERIFIED - NATIVE`
- **Single & Multi-Entity:** Supports **Single-Entity** and **Multi-Entity** setups (choosing either *Interdependent* shared-directory cross-reporting entities or *Independent* isolated entity databases), **Locations**, nested **Parent-Child Departments**, **Designations**, **Streams**, and custom **Cost Center** fields/tags, plus an auto-generated permission-aware **Org Chart (Organization Tree View)**.

### 6. Employee Creation
- **Status:** `VERIFIED - NATIVE`
- **Direct, ATS Sync & Bulk Import:** Add individual users/profiles via *Employee Information*, auto-push hired candidates from **Zoho Recruit**, or run **Import Employee Profiles** (`Settings > Employee Profiles > Import`) from `.xls`/`.csv` with field mapping and duplicate handling. Exact field count is tenant-customizable via drag-and-drop form builder.

### 7. Employee Profile
- **Status:** `VERIFIED - NATIVE`
- **Customizable Tabular Forms:** Houses personal, work/reporting, family/dependents, education, prior experience, skills, assets, statutory/bank records (synced with Zoho Payroll), and categorized **Employee Documents** (organization files + employee confidential uploads).

### 8. Recruitment
- **Status:** `VERIFIED - ADDON/INTEGRATION`
- **Zoho Recruit Integration:** Full ATS capabilities—job requisitions, branded career portals, job board multiposting, AI resume parsing, interview scheduling/scorecards, and offer management—are delivered via **Zoho Recruit** (available as a separate first-party Zoho product or bundled in **Zoho People Plus**) with native one-click candidate push into Zoho People.

### 9. Preboarding
- **Status:** `VERIFIED - NATIVE`
- **Candidate Onboarding Flow:** Native **Candidate Onboarding** service in Zoho People (`Settings > Onboarding`) provides a dedicated pre-Day-1 candidate portal for company welcome content, personal/statutory form submission, policy reading, and document uploads prior to joining.

### 10. Onboarding
- **Status:** `VERIFIED - NATIVE`
- **Checklists, eSign & Probation:** Configurable Candidate and Employee **Onboarding Checklists** assigning tasks across IT, Facilities, HR, and managers; Mail Merge letter templates integrated natively with **Zoho Sign** (including **Aadhaar eSign**), **DocuSign**, and **Adobe Sign**; and automated **probation tracking & confirmation workflows**.

### 11. Attendance
- **Status:** `VERIFIED - NATIVE`
- **Capture & Verification:** Web & mobile check-in/out, GPS **geo-fencing** and trusted **IP restrictions**, AI **Facial Recognition** on mobile and tablet **People Kiosk**, physical **biometric device sync** (via API/agent bridge), **Attendance Regularisation** approval workflows, missing-punch notifications, and pay-period locking synced to Zoho Payroll.

### 12. Leave
- **Status:** `VERIFIED - NATIVE`
- **Entitlements & Rules:** Fixed, experience-based, grant-based, and attendance-based leave types; automated weekly/monthly/annual **accruals**; carry-forward & lapse limits; **Leave Encashment** synced to Zoho Payroll; location-based mandatory and **Optional/Restricted Holidays**; and configurable **Sandwich Rule** (`Settings > Leave > Additional Options`) and leave-clubbing restrictions.

### 13. Shift Management
- **Status:** `VERIFIED - NATIVE`
- **Scheduling & Comp-Off:** Custom shift master (paid/unpaid breaks, grace periods, late marks), department/location **Roster Planning**, automated **Shift Rotation** schedulers, **night / cross-midnight shifts** with **Shift Differentials** (% or flat hourly allowance), per-shift **Overtime** approval workflows, and automated **Compensatory Off Scheduler** (`Settings > Leave > Automation`).

### 14. Payroll
- **Status:** `VERIFIED - ADDON/INTEGRATION`
- **Zoho Payroll India Native Sync:** Standalone Zoho People delegates payroll execution to **Zoho Payroll India** (`zoho.com/in/payroll/`), a first-party sister application natively pre-integrated with Zoho People (and bundled in Zoho People Plus). Together they provide configurable CTC & salary structures, LOP/OT/encashment auto-sync, pay-run preview/validation/lock, retrospective **arrears**, **loans & salary advances** with EMI recovery, flexible benefit **reimbursements**, and consolidated **Full & Final (F&F) settlement**.

### 15. Statutory Compliance (India)
- **Status:** `VERIFIED - ADDON/INTEGRATION`
- **Delivered via Zoho Payroll India (`zoho.com/in/payroll/payroll-compliance/`):**
  - **EPF & EPS:** 12% or restricted ceiling calculations, employer EPF/EPS split, ECR text file generation (`VERIFIED - ADDON/INTEGRATION`).
  - **ESI, State PT & LWF:** Auto wage-threshold ESI, multi-state PT slabs/cycles, and state-wise LWF (`VERIFIED - ADDON/INTEGRATION`).
  - **TDS, Form 16 & Form 24Q:** Old vs. New Tax Regime projections, ESS investment declarations & POI review, digitally signed **Form 16**, and quarterly **Form 24Q** return data (`VERIFIED - ADDON/INTEGRATION`).
  - **Gratuity & Bonus:** Payment of Gratuity Act (5-year service F&F calculation) and Payment of Bonus Act (8.33%–20% statutory bonus) (`VERIFIED - ADDON/INTEGRATION`).
  - **Minimum Wages:** Basic/allowance wage structuring supported; automated state-gazette floor blocking is `PARTIAL` (`UNKNOWN / DEMO REQUIRED` for real-time state notification enforcement).

### 16. Performance Management
- **Status:** `VERIFIED - NATIVE`
- **PMS Suite:** Cascading **OKRs**, **KRAs & Goals** (linkable to timesheets), continuous feedback, **360-degree multi-rater assessments**, multi-stage appraisal cycles, **Bell Curve / Normalization** (`Settings > Performance > Appraisal`), salary increment recommendations, LMS course gap recommendations, and formal **Performance Improvement Plans (PIP)**.

### 17. Learning Management
- **Status:** `VERIFIED - NATIVE`
- **Zoho People LMS:** Native built-in LMS supporting **self-paced and blended learning** (virtual/classroom ILT), structured **Learning Plans**, online/offline **assessments & grading**, course completion certificates, learner discussion forums, and competency/appraisal integration.

### 18. Employee Self-Service (ESS)
- **Status:** `VERIFIED - NATIVE`
- **Web & Mobile App:** iOS/Android mobile app + web portal supporting check-ins, leave, shift views, timesheets, course enrollment, payslips/tax declarations/POI (with Zoho Payroll), document downloads, and the native **Cases (HR Helpdesk)** ticketing module with categories, knowledge base, and **SLA tracking**.

### 19. Employee Exit
- **Status:** `VERIFIED - NATIVE`
- **Offboarding Service:** Employee resignation submission, multi-level resignation approval, notice period & buyout/shortfall tracking, multi-department clearance checklists & asset return tasks, exit interviews, Zoho Payroll F&F sync, and automated **Relieving & Experience Letter** generation (`Offboarding > Documents`).

### 20. Reports
- **Status:** `VERIFIED - NATIVE`
- **Standard, Custom & BI:** Module standard reports, custom tabular/summary report builder, **Scheduled Reports** (Daily/Weekly/Monthly email delivery in XLS, CSV, PDF), plus native connector to **Zoho Analytics** for cross-functional BI dashboards.

### 21. Integrations
- **Status:** `VERIFIED - NATIVE`
- **Comprehensive Ecosystem:** Native sync with **Zoho Books** (plus **QuickBooks, Tally, and SAP** integration/migration pathways); **Direct Bank Payouts** in Zoho Payroll via **Zoho Payments, HSBC, ICICI Bank, and YES Bank**; **Aadhaar eSign** via **Zoho Sign** (plus DocuSign/Adobe Sign); **SAML 2.0 SSO** (Entra ID, Okta, OneLogin, Google, Auth0, ADFS); **Webhooks** with success/failure retry logs; JSON **REST API**; and native **Slack, Microsoft Teams, and WhatsApp** integrations.

### 22. Workflow Automation
- **Status:** `VERIFIED - NATIVE`
- **Automation Suite:** Multi-stage conditional **Approvals** (system, cumulative, or criteria-based), event- and date-triggered **Workflow Rules** (field updates, mail alerts, checklists, webhooks, custom **Deluge** functions), **Blueprint** process enforcement, auto-reminders, and **SLA escalations**.

---

## Competitor 5: factoHR

### 1. Official Product Documentation
- **Status:** `PARTIAL`
- **Domains & Portals:**
  - Product & Compliance Guides: `https://factohr.com`
  - Public Knowledge Base & Admin SOPs: `https://help.factohr.com/knowledgebase/` and `https://help.factohr.com/docs/faqs/`
  - Self-Serve Trial Signup Portal: `https://go.factohr.com/`
  - **Access Note:** Public KB covers step-by-step admin configuration across Core HR, Leave, Shift, Attendance, Payroll, and Exit, whereas full developer REST API endpoint schemas and API keys are provisioned to authenticated customers/implementation teams (`UNKNOWN / DEMO REQUIRED` for public API reference docs).

### 2. Registration Process
- **Status:** `VERIFIED - NATIVE`
- **Model:** Self-serve free trial portal at `https://go.factohr.com/` alongside guided product specialist demo booking on `factohr.com`.
- **Documented Signup Fields:** Email Address, Password, Mobile/Phone Number (verified via SMS or WhatsApp **OTP**), Company Name, Industry dropdown, Client Login URL/Subdomain prefix (`app.factohr.com/<client>`), and a workspace data toggle (*"Generate sample data"* vs. *"I will fill my own data"*).

### 3. Company Onboarding
- **Status:** `VERIFIED - NATIVE`
- **Get Started Wizard (`help.factohr.com/knowledgebase/getstarted/`):** Guides first-time admins through company profile setup, financial year configuration, organizational categories (branches/departments/designations), shift & leave setup, salary master structures, and bulk Excel file imports (or instant exploration via pre-populated sample data).

### 4. Tenant Configuration
- **Status:** `VERIFIED - NATIVE`
- **Multi-Company & Branding:** Dedicated client URLs (`<company>.factohr.com` or `app.factohr.com/<client>`), custom top-left corporate logo branding, single-login **Multi-Company / Multi-Entity switcher** (`Change User` / company code dropdown), granular module-by-module **Role-Based Access Control (RBAC)**, multi-timezone attendance/shift support, and multi-currency expense/payroll settings.

### 5. Organization Setup
- **Status:** `VERIFIED - NATIVE`
- **Structure:** Multi-entity legal companies, branches/locations, business units/categories, departments, designations, grades, **Cost Centers**, and an automatically generated visual **Organization Chart**.

### 6. Employee Creation
- **Status:** `VERIFIED - NATIVE`
- **Wizard & Bulk Import (`help.factohr.com/docs/faqs/how-to-create-an-employee/`):** Manual creation wizard under **Employees > Employee Master > Add an Employee** (documented mandatory baseline fields include Employee Code, First Name, Gender, Date of Birth, and Date of Joining; exact total optional field count across tabs is `UNKNOWN / DEMO REQUIRED`), plus bulk Excel **File Import** directly from Employee Master.

### 7. Employee Profile
- **Status:** `VERIFIED - NATIVE`
- **Master Tabs:** Centralizes Personal & Family Details, Identity/KYC Documents, Education & Prior Employment, Assets, **Salary Master**, **Bank Details**, **PF/ESIC Statutory Details**, and custom user-defined fields.

### 8. Recruitment
- **Status:** `VERIFIED - NATIVE`
- **ATS Module (`factohr.com/recruitment/`):** Digital **Manpower Requisition** with multi-level approval workflows auto-converting to job openings, career portal publishing, **AI-powered JD generation, resume parsing, and interview question suggestions**, applicant pipeline tracking, interview evaluations, and configurable offer letters.

### 9. Preboarding
- **Status:** `VERIFIED - NATIVE`
- **Candidate Self-Service Portal (`factohr.com/onboarding-software/`):** Automated pre-boarding invitation emails grant selected candidates access to a dedicated pre-Day-1 portal to fill personal/bank forms and upload mandatory vs. optional KYC/educational documents directly into the core HRIS.

### 10. Onboarding
- **Status:** `VERIFIED - NATIVE`
- **Digital Joining Kit & Probation:** Configurable onboarding checklists, digital joining kits, customizable offer & appointment letter templates with **e-signatures**, digital handbook/policy acknowledgements, asset allocation, and post-joining **probation review & confirmation workflows**.

### 11. Attendance
- **Status:** `VERIFIED - NATIVE`
- **Capture & Anti-Spoofing (`factohr.com/attendance-management-system/`):** Real-time sync with **200+ biometric hardware devices** (eSSL, ZKTeco, etc.), web punch, mobile GPS/Wi-Fi **geo-fencing & geo-tagging**, touchless **AI facial recognition with liveness detection** (blocking photo/video spoofing), selfie punch, mobile ESS **Attendance Regularisation**, and monthly **Submit Attendance** (`help.factohr.com/knowledgebase/submitattendance/`) locking payable days/LOP/OT for payroll.

### 12. Leave
- **Status:** `VERIFIED - NATIVE`
- **Leave Engine (`help.factohr.com/knowledgebase/manageleavepolicy/`):** Custom leave types aligned to Shops & Establishments Acts, automated monthly/quarterly/annual & pro-rata **accruals**, automated year-end **carry-forward** caps and lapses, payroll-linked **Leave Encashment**, branch/region holiday calendars & **Optional/Restricted Holidays**, and configurable **Sandwich** (including presence-on-adjacent-off-day exceptions) and **Leave Clubbing** rules.

### 13. Shift Management
- **Status:** `VERIFIED - NATIVE`
- **Manage Shift (`help.factohr.com/knowledgebase/manageshift/`):** Supports *Time-Based*, *Flexi*, *Capture Work Hours*, and *Auto Shifts*; category-wise or employee-wise **Work Schedule/Roster** assignment with WEF dates; 24×7 rotational and **night / cross-midnight shifts**; configurable **Overtime** policies synced to payroll; and multi-level **Compensatory Off (Comp-Off)** credit & utilization workflows.

### 14. Payroll
- **Status:** `VERIFIED - NATIVE`
- **Payroll Engine (`help.factohr.com/knowledgebase/payroll/`):** Multi-structure **Salary Master & CTC breakup**, automated proration from `Submit Attendance`, pre-payroll validation & preview runs, payroll freeze/lock, retroactive **Arrears**, **Loans & Advances** (principal + interest EMI recovery), travel & expense **Reimbursements**, and dedicated **Final Settlement (F&F)** (`help.factohr.com/knowledgebase/finalsettlement/`).

### 15. Statutory Compliance (India)
- **Status:** `VERIFIED - NATIVE`
- **India Compliance Suite (`factohr.com/payroll-compliance/`):**
  - **EPF & EPS:** Rules, wage component mapping, PF arrears, ECR & Joint Declarations (`VERIFIED - NATIVE`).
  - **ESI:** 6-month contribution block tracking, wage thresholds, arrears, ESIC returns (`VERIFIED - NATIVE`).
  - **State PT & LWF:** Automated state-wise PT slabs (e.g., Form 5) and state LWF rules (`VERIFIED - NATIVE`).
  - **TDS, Form 16 & Form 24Q:** Old vs. New Tax Regime declarations, investment proof verification, ad-hoc tax adjustments, **Form 24Q** quarterly statements, and **Form 16** certificates (`VERIFIED - NATIVE`).
  - **Gratuity & Bonus:** Payment of Gratuity Act F&F calculations and Payment of Bonus Act payouts (`VERIFIED - NATIVE`).
  - **Minimum Wages:** Compensation floor structuring aligned to Minimum Wages notifications (`PARTIAL` — automated real-time state-gazette blocking inside UI is `UNKNOWN / DEMO REQUIRED`).

### 16. Performance Management
- **Status:** `VERIFIED - NATIVE`
- **PMS (`factohr.com/performance-management-software/india/`):** **OKR & KRA/KPI** goal alignment with weightages and sub-goals, continuous feedback & 1-on-1 meeting logs, **360-degree multi-rater reviews**, **Bell Curve rating normalization**, direct appraisal-to-payroll increment/incentive linkage, and **Performance Improvement Plans (PIP)**.

### 17. Learning Management
- **Status:** `VERIFIED - NATIVE`
- **Native LMS (`factohr.com/learning-management-system/`):** Built-in HTML5 responsive LMS supporting blended classroom & self-paced e-learning courses, role-based course assignments, training calendars, customizable **assessments with time limits and negative marking**, completion certifications, and learner analytics dashboards.

### 18. Employee Self-Service (ESS)
- **Status:** `VERIFIED - NATIVE`
- **Mobile-First ESS & "Fia" Chatbot:** iOS & Android mobile app (with QR-code company login) + web ESS covering GPS/face-recognition attendance, leave/comp-off/regularisation, travel & expense claims, payslips, tax declarations & POI uploads, letter downloads, and **"Fia" AI conversational HR chatbot & Helpdesk** ticketing.

### 19. Employee Exit
- **Status:** `VERIFIED - NATIVE`
- **E-Resignation & Final Settlement:** Digital resignation submission & approval workflow, notice period recovery/shortfall computation, multi-department asset & no-dues clearance checklists, exit interviews, integrated **Final Settlement (F&F)** processing, and templated **Relieving & Experience Letter** generation accessible on ESS.

### 20. Reports
- **Status:** `VERIFIED - NATIVE`
- **200+ Standard & Custom Reports:** Over 200 pre-built payroll, statutory, attendance, and attrition reports; ad-hoc **Custom Report Builder**; automated **Scheduled Reports** emailed periodically; and **Excel, PDF, CSV, and Word** exports.

### 21. Integrations
- **Status:** `PARTIAL`
- **Supported Integrations:** Accounting & ERP connectors (**Tally, QuickBooks, Zoho Books, SAP HCM / SAP SuccessFactors**); corporate bank salary disbursement file formats (**ICICI, HDFC**, etc.); **Aadhaar KYC & eSign**; **SSO** (Microsoft Entra ID / Azure AD, Google Workspace); **WhatsApp, Slack, and Microsoft Teams** notifications; and REST API / Webhooks.
- **Documented Gaps (`PARTIAL`):** Public self-serve REST API/Webhook schema documentation is customer-gated (`UNKNOWN / DEMO REQUIRED` without client login), and bank disbursements primarily rely on bank-specific upload file generation unless custom corporate banking API connectors are provisioned during enterprise implementation.

### 22. Workflow Automation
- **Status:** `VERIFIED - NATIVE`
- **Multi-Level & Maker-Checker Engine:** Multi-stage sequential/maker-checker approval chains across requisitions, attendance regularisations, leaves, travel/expenses, payroll, and exits; conditional routing; mobile bulk approvals; automated reminders; and **automatic SLA breach escalation** to higher authorities.

---

---

## Competitor 6: HROne (`hrone.cloud`)

### 1. Official Product Documentation (Domains & Help Portals)
- **Primary Marketing & Feature Hub:** `https://hrone.cloud/` and module hubs under `https://hrone.cloud/hr-software/` and `https://hrone.cloud/guide/`.
- **Application Login Portal:** `https://app.hrone.cloud` (authenticated customer/employee tenant access).
- **Public API Documentation:** `https://openapi.hrone.cloud` (exposes REST endpoints such as biometric punch ingestion `/api/external/timeOffice/PushBiometricData` and workforce reporting `/api/external/workforce/report/workExperience`, alongside managed endpoints under `hronemanagedapi.hrone.cloud`).
- **Customer Help Desk:** `https://help.hrone.cloud` and `hr-one_support@hrone.cloud` — step-by-step UI manuals and ticket submission require authenticated customer credentials (**`PARTIAL`** public documentation).

### 2. Registration Process
- **Model:** **Sales-assisted / Demo-gated** (no instant self-serve workspace provisioning). Although HROne markets a *"Get Free Trial"* / *"Book a Free Demo"* CTA across `https://hrone.cloud/`, submitting the form triggers sales consultation and assisted backend tenant provisioning (typically scoped for organizations with 50+ employees).
- **Documented Public Form Fields:** Work Email (`*`), Mobile Phone Number with country code (`+91`), Company Name, and Company Size / Employee Range selector (`1–50`, `51–100`, `101–200`, `201–500`, `501–1000+`).
- **Post-Submission Tenant Activation Screens:** **`UNKNOWN / DEMO REQUIRED`**.

### 3. Company Onboarding
- **Implementation Flow:** Assisted onboarding led by HROne implementation specialists covering company hierarchy setup, time-office/leave policy mapping, pay group and statutory configuration, legacy employee data migration via Excel/CSV templates, and 3-tier access rollout.
- **Internal First-Run Admin Setup Wizard Screens & Exact Step Count:** **`UNKNOWN / DEMO REQUIRED`**.

### 4. Tenant Configuration
- **Verified Capabilities:** Single-instance multi-entity tenant support, 3-tier Role-Based Access Control (RBAC) mirrored to the organizational permission tree (entity, org unit, and role levels), configurable policy assignment by grade/location/entity, and enterprise SSO/SAML support.
- **Internal Tenant Branding / White-Labeling Screen Controls:** **`UNKNOWN / DEMO REQUIRED`**.

### 5. Organization Setup
- **Legal Entities:** Native single-instance multi-entity management supporting multiple subsidiaries, LLPs, or sister companies with independent TAN/PF/ESI/PT statutory mappings and consolidated group dashboards (`https://hrone.cloud/blog/hr-software-multi-entity-companies-india/`).
- **Hierarchy Elements:** Business units, branches/work locations (with state mapping for PT/LWF/minimum wages), departments, designations, grades/bands, cost centers, and dynamic Org Chart supporting matrix and dotted-line reporting.

### 6. Employee Creation
- **Creation Paths:**
  1. **Automated Preboarding-to-Core-HR Sync:** Candidate data captured during recruitment and preboarding auto-populates the Core HR employee master without duplicate entry (`https://hrone.cloud/hr-software/onboarding/`).
  2. **Bulk Import:** Admin Excel/CSV template download and column-mapped bulk upload for legacy migrations or batch hiring.
  3. **Manual Admin Creation:** Supported in Core HR; **exact authenticated wizard step count, exact field count, and inline validation rules are `UNKNOWN / DEMO REQUIRED`**.

### 7. Employee Profile
- **Verified Profile Domains:** Personal details, organizational assignment (entity, business unit, location, department, designation, grade, cost center, reporting manager), identity/KYC & statutory records (PAN, Aadhaar, UAN/PF, ESIC), bank payout details, compensation/pay group mapping, and digital document vault/templates.
- **Exact Authenticated UI Tab Order & Field Counts:** **`UNKNOWN / DEMO REQUIRED`**.

### 8. Recruitment
- **Native ATS (`https://hrone.cloud/hr-software/recruitment/`):** Job requisitions, career portal & job board/referral sourcing sync, bulk candidate import, AI Interviewer / candidate screening, interview scheduling & evaluation workflows, integrated CTC calculation using payroll rules, and template-based digital offer rollout with online acceptance links.

### 9. Preboarding
- **Candidate Portal (`https://hrone.cloud/hr-software/onboarding/`):** Triggered automatically upon digital offer acceptance; sends a secure profile completion link where joiners enter personal/statutory details, upload identity/compliance documents prior to Day 1, and initiate integrated Background Verification (BGV) via partners (OnGrid, Spring Verify, CFirst).

### 10. Onboarding
- **Day-1 & Post-Joining Workflows:** Automated welcome workflows, department/IT/asset allocation checklists, digital appointment/policy letters with e-signature integration (e.g., ItsCredible), automatic enrollment into attendance/leave/payroll policies, and probation tracking with confirmation evaluation reminders and workflows.

### 11. Attendance
- **Multi-Modal Capture (`https://hrone.cloud/hr-software/attendance/`):** Biometric hardware integration via real-time push API (`openapi.hrone.cloud`), web check-in, and mobile app punch.
- **Location & Identity Controls:** GPS geo-fencing (virtual latitude/longitude perimeters for offices/client sites), geo-tagged field check-ins linked with travel/expense, and selfie/facial recognition with liveness detection to prevent buddy punching.
- **Controls:** Automated missing-punch/late-mark/early-departure anomaly detection, employee attendance regularisation workflows, and payroll-cycle attendance locking/cutoffs.

### 12. Leave
- **Policy Engine (`https://hrone.cloud/guide/leave-management/`):** Configurable leave types (CL, SL, EL/PL, maternity/paternity, unpaid/LOP), automated periodic accruals, carry-forward and lapse rules, leave encashment synced with payroll/F&F, location-wise and optional holiday calendars, and configurable sandwich/clubbing rules.

### 13. Shift Management
- **Time-Office Rostering (`https://hrone.cloud/hr-software/attendance/`):** Shift master with grace rules per location, complex multi-shift plant rotations (e.g., 3-shift manufacturing cycles), night/cross-midnight shift handling, skill/availability-based roster auto-allocation, custom overtime multipliers aligned with Factories Act / Shops & Establishments rules, and compensatory-off (comp-off) generation.

### 14. Payroll
- **Payroll Engine (`https://hrone.cloud/hr-software/payroll/`):** Configurable multi-component salary structures and CTC breakups by pay group/entity, pre-payroll validation & compliance error sheets prior to locking payout, payroll preview & lock, automated retroactive salary revision arrears, employee loans & advances with EMI recovery, expense/reimbursement claims, bank transfer advice file generation, and integrated Full & Final (F&F) settlement processing.

### 15. Statutory Compliance (India)
- **Verified Native Coverage (`https://hrone.cloud/hr-software/payroll/`):**
  - **EPF & EPS:** Automated 12% employee and 3.67% EPF + 8.33% EPS (wage-ceiling capped) calculations with direct EPFO ECR file generation.
  - **ESI:** Wage-threshold eligibility check (₹21,000/month gross) with 0.75% employee / 3.25% employer split and monthly challan statements.
  - **State PT:** Multi-state slab engine dynamically mapped to employee work location.
  - **TDS (Old vs New Regime), Form 16 & Form 24Q:** Dynamic Old vs New tax regime calculation via ESS investment declarations, quarterly Form 24Q e-TDS output, and annual Form 16 (Parts A & B) distribution (including ClearTax integration options).
  - **Gratuity, Bonus, LWF & Minimum Wages:** Statutory Gratuity and Payment of Bonus Act computations, state-wise periodic LWF deductions, and multi-state minimum wage rule mapping by work state.

### 16. Performance Management
- **Native PMS (`https://hrone.cloud/hr-software/performance/`):** OKRs (Objectives & Key Results) and KRA/KPI goal frameworks, continuous check-ins and feedback, 360-degree multi-rater reviews, configurable periodic appraisal cycles, 9-Box talent matrix & bell-curve normalization/calibration, performance-linked increment recommendations, and Performance Improvement Plan (PIP) tracking.

### 17. Learning Management
- **Partner-Integrated Approach (`VERIFIED - ADDON/INTEGRATION`):** HROne does not position a standalone proprietary SCORM course-authoring LMS; instead, it connects performance skill-gap outputs and employee records to specialized third-party LMS partners (such as Skills Caravan) via its integrations marketplace (`https://hrone.cloud/integration/`).

### 18. Employee Self-Service (ESS)
- **Web, Mobile & Conversational AI:** Native iOS and Android mobile app (`https://hrone.cloud/mobile-app/`) advertising 110+ HR tasks in 3 clicks; **One AI** Employee AI Agent (`https://hrone.cloud/employee-ai-agent/`) plus optional WhatsApp (`https://hrone.cloud/add-ons/whatsapp-bot/`) and MS Teams (`https://hrone.cloud/add-ons/teams-bot/`) conversational bots; password-protected payslips & Form 16 downloads, IT declarations & proof uploads, leave/attendance/reimbursement requests, and SLA-tracked employee Helpdesk (`https://hrone.cloud/hr-software/helpdesk/`).

### 19. Employee Exit
- **Separation Lifecycle:** ESS resignation submission, notice period tracking with automated notice buyout / shortfall recovery in F&F, multi-department/asset/IT clearance checklists, structured exit interview questionnaires, automated F&F payroll computation, and template-based relieving/experience letter generation.

### 20. Reports
- **Reporting & Dashboards:** Pre-built statutory, payroll, attendance, and CXO workforce analytics dashboards; configurable custom report builder for ad-hoc HR/finance summaries; scheduled email report distribution; exports in Excel, CSV, and PDF formats. (Exact authenticated report builder UI step flow: **`UNKNOWN / DEMO REQUIRED`**.)

### 21. Integrations
- **Ecosystem (`https://hrone.cloud/integration/` & `https://openapi.hrone.cloud`):** Tally & SAP ERP financial connectors, biometric device push APIs, bank payout format generators, BGV partners (OnGrid, Spring Verify, CFirst), digital e-sign (ItsCredible), ClearTax, Pineperks rewards, SSO/SAML (Azure AD/Okta), public OpenAPI REST endpoints & webhooks, and add-on bots for Microsoft Teams and WhatsApp (Slack native bot not prominently documented -> **`PARTIAL`** chat app coverage for Slack specifically, full coverage for Teams/WhatsApp).

### 22. Workflow Automation
- **Engine & InboxForHR (`https://hrone.cloud/inbox-for-hr/`):** 127+ pre-built configurable HR workflows across hire-to-retire, single-screen **InboxForHR** task/approval hub, multi-stage sequential approval chains, conditional routing by grade/department/location/cost center/amount, automated pending-task reminders, and time-bound SLA escalations.

---

## Competitor 7: ZingHR (`zinghr.com`)

### 1. Official Product Documentation (Domains & Help Portals)
- **Primary Enterprise Domain:** `https://www.zinghr.com/` with solution pages under `/hrms`, `/solutions/payroll-services`, `/solutions/workforce-management`, `/solutions/talent-acquisition`, and `/solutions/zing-intelligence-hub`.
- **Tenant & LMS Portals:** Client web gateways (e.g., `portal.zinghr.com`) and LMS portals (`https://learn2.zinghr.com`, `https://lmsnext.zinghr.com`).
- **Help Center & Developer API Docs:** Enterprise customer support runs via authenticated Jira Service Management / customer success desks, and REST API documentation is provisioned privately per enterprise client or certified integration partner rather than exposed on an open public developer portal (**`PARTIAL`** public documentation; private docs **`UNKNOWN / DEMO REQUIRED`**).

### 2. Registration Process
- **Model:** **Demo-gated enterprise onboarding** (`https://www.zinghr.com/book-a-demo`). No self-serve free trial or instant sandbox signup exists.
- **Documented Public Form Fields (`book-a-demo`):** First Name, Last Name, Company Name, Designation, Business Email, Phone Number (with country code selector), Number of Employees (`< 1,000`, `1,000 - 5,000`, `5,000 - 10,000`, `10,000+`), and Website.
- **Authenticated Login Fields (Verified on Client Portals):** Company Code, Employee Code, Password (plus OTP, SSO, and quick Punch In/Out options).

### 3. Company Onboarding
- **Implementation Flow:** Enterprise solution-architect-led implementation covering multi-entity blueprinting, statutory registration mapping, legacy data migration, biometric/ERP integration, and custom workflow matrix setup.
- **Internal Provisioning & Setup Wizard UI:** **`UNKNOWN / DEMO REQUIRED`**.

### 4. Tenant Configuration
- **Verified Capabilities:** Multi-tenant isolation with white-labeling (corporate logos, color themes, custom portals), granular jurisdiction-scoped Role-Based Access Control (RBAC), multi-currency/multi-country localization (India, MEA, SEA), and user-defined custom attributes.
- **Internal Admin Configuration Screens:** **`UNKNOWN / DEMO REQUIRED`**.

### 5. Organization Setup
- **Multi-Entity & Hierarchy (`https://www.zinghr.com/hrms`):** Multi-legal-entity conglomerate architecture under one master umbrella with entity-level statutory compliance and consolidated group payroll/BI views; business units, branches/locations, departments, designations, grades/bands, cost centers, and automated hierarchical Org Chart.

### 6. Employee Creation
- **Creation Paths:**
  1. **Zero-Touch ATS/Onboarding Sync:** Selected candidates from ZingHire / Digital Onboarding flow directly into Core HR and payroll master databases with Aadhaar OTP eKYC data (`https://www.zinghr.com/solutions/talent-acquisition`).
  2. **Bulk Upload / API Sync:** Enterprise bulk import templates and bidirectional ERP/API sync.
  3. **Manual Admin Creation:** **Exact authenticated form steps, field count, and UI validations are `UNKNOWN / DEMO REQUIRED`**.

### 7. Employee Profile
- **Verified Profile Domains:** Core employment & hierarchy mapping, eKYC-verified identity & statutory details (PAN, Aadhaar, UAN, PF, ESIC, PT state), banking details, compensation structure, competency/learning records, and digital document repository.
- **Exact Authenticated UI Tab Layout & Field Count:** **`UNKNOWN / DEMO REQUIRED`**.

### 8. Recruitment
- **ZingHire / AI Talent Acquisition (`https://www.zinghr.com/solutions/talent-acquisition`):** Requisition approvals, AI-assisted JD generation (ZingBot), multi-channel job board/career portal/IJP publishing, AI resume parsing & fitment score ranking, automated AI video interviews with transcripts and behavioral insights, interview scheduling, and digital offer letter generation.

### 9. Preboarding
- **Pre-Joining Portal & Mobile App:** Dedicated ZingHR Onboarding mobile/web journey starting immediately at offer rollout; paperless document upload, Aadhaar OTP-based eKYC and partner BGV (e.g., AuthBridge), policy review, pre-day-1 questionnaires, and team introduction touchpoints to reduce offer drop-offs.

### 10. Onboarding
- **Zero-Touch Digital Onboarding:** Paperless joining kits, legally compliant digital offer/appointment signing via integrated e-sign gateways (such as JioSign) delivered over email/WhatsApp, IT/admin checklist workflows, automatic UAN/statutory seeding, and probation lifecycle tracking with confirmation/extension workflows.

### 11. Attendance
- **10+ Capture Modes (`https://www.zinghr.com/solutions/workforce-management`):** Biometric hardware & RFID integration, web/IP-restricted clock-in, QR codes, and mobile app punch-in.
- **AI Facial Recognition & Geofencing:** Mobile and kiosk AI facial recognition to prevent proxy punching, GPS geofencing around offices/warehouses/project sites, agentic AI anomaly detection (via *Ghrowth.ai*) flagging buddy punching or abnormal overtime spikes, attendance regularisation workflows, and payroll-cutoff locking.

### 12. Leave
- **Leave Engine:** Custom leave categories, automated accrual/credit schedules, carry-forward and encashment rules, location/entity-specific holiday calendars (including optional holidays), configurable sandwich leave rules, and real-time LOP sync into payroll.

### 13. Shift Management
- **Dynamic Rostering (`https://www.zinghr.com/solutions/workforce-management`):** Branch- and department-specific shift masters, rotational and night/cross-midnight shifts, AI-backed demand forecasting & auto-shift allocation, manager-approved shift-swap workflows, overtime tracking, and comp-off rules aligned with Factories Act / Shops & Establishments compliance registers.

### 14. Payroll
- **ZingZeroTAP Engine (`https://www.zinghr.com/solutions/payroll-services`):** Multi-entity salary structures & CTC breakups, Zero-Touch Automated Payroll (*ZingZeroTAP*) connecting punch-to-pay without manual CSV handoffs, pre-payroll exception/anomaly checks, preview & lock, retroactive arrears computation, employee loans & EMI deductions, travel/expense reimbursements, direct bank payout files/API disbursements, and automated multi-entity Full & Final (F&F) settlement.

### 15. Statutory Compliance (India)
- **Verified Native Coverage (`https://www.zinghr.com/blogs/statutory-compliance-in-hr`):**
  - **EPF & EPS:** Automated PF/EPS/EDLI split calculations against statutory wage ceilings and EPFO ECR file generation.
  - **ESI:** Wage-limit eligibility tracking, employer/employee contribution split, and ESIC portal filing outputs.
  - **State PT:** Multi-state PT slab engine across Indian jurisdictions.
  - **TDS (Old vs New Regime), Form 16 & Form 24Q:** Dynamic income tax projection under Old and New tax regimes, digital investment proof workflows, quarterly Form 24Q e-TDS return preparation, and annual Form 16 (Parts A & B) generation.
  - **Gratuity, Bonus, LWF & Minimum Wages:** Tenure-based Gratuity calculation, Payment of Bonus Act (8.33%–20%) computation, state-specific LWF deductions, multi-state minimum wage compliance mapping, and C-suite compliance posture tracking via *Ghrowth.ai*.

### 16. Performance Management
- **Native PMS:** Strategic OKR and KRA/KPI goal cascading, ongoing check-ins & continuous feedback, 360-degree multi-rater appraisals, bell-curve calibration and performance analytics, increment/compensation linkage, and Performance Improvement Plan (PIP) lifecycle tracking.

### 17. Learning Management
- **Native LMS — ZingLearn (`https://lmsnext.zinghr.com` / `https://learn2.zinghr.com`):** Native mobile-first e-learning platform supporting self-paced courses, multimedia training modules, competency mapping, assessments, and mandatory compliance certifications.

### 18. Employee Self-Service (ESS)
- **Web, Mobile & Captain Zingo:** Full Android/iOS mobile app and web ESS portal featuring **Captain Z / Captain Zingo** conversational AI chatbot, tax regime & investment declarations, payslip/Form 16 downloads, leave/attendance/claim requests, and SLA-driven employee Helpdesk ticketing.

### 19. Employee Exit
- **Offboarding & Zero-Touch F&F:** Digital resignation initiation, notice period tracking with shortfall/buyout adjustments, cross-department & asset handover clearances, exit interviews, automated multi-entity F&F settlement computation (factoring leave encashment, gratuity, loans, notice pay, TDS), and relieving/experience letter issuance.

### 20. Reports
- **Zing Intelligence Hub (`https://www.zinghr.com/solutions/zing-intelligence-hub`):** Pre-built statutory, MIS, and payroll variance registers; Power BI-backed C-suite analytics & *Ghrowth.ai* command centers; configurable custom report generation and scheduled post-cycle email reports in Excel, CSV, and PDF formats. (Exact authenticated custom report builder screen controls: **`UNKNOWN / DEMO REQUIRED`**.)

### 21. Integrations
- **Enterprise Ecosystem (`https://www.zinghr.com/hrms`):** 100+ pre-built enterprise integrations covering SAP (ERP & SuccessFactors), Oracle, Workday, and Tally; direct bank payout channels; Aadhaar eKYC, AuthBridge BGV, and JioSign e-signatures; SSO/SAML (Microsoft Entra ID/Azure AD, Okta); MS Teams & WhatsApp conversational workflows; bidirectional REST APIs & webhooks (API docs privately gated).

### 22. Workflow Automation
- **Workflow & SLA Engine:** Multi-stage approval matrices across HR, finance, and line managers; conditional routing by entity/grade/hierarchy/budget status; automated reminders/nudges; and SLA timers with automatic upward escalation when turnaround thresholds are breached.

---

## Competitor 8: Pocket HRMS (`pockethrms.com`)

### 1. Official Product Documentation (Domains & Help Portals)
- **Public Knowledge Base (`VERIFIED - NATIVE`):** `https://docs.pockethrms.com/` (GitBook-hosted public documentation covering Cloud Admin Portal, ESS Web Portal, Pocket HRMS 2.0 Mobile App, Module Guides, FAQs, and Product Updates with exact menu paths).
- **Primary Marketing & Support Sites:** `https://www.pockethrms.com/` and `https://www.pockethrms.com/support/` (`support@pockethrms.com`).
- **Application Portals:** `https://cloud.pockethrms.com/` (HR/Admin Cloud Portal) and `https://ess.pockethrms.com/` (Employee Self-Service Portal).
- **Public Standalone API Reference:** Not published on an open developer subdomain (**`UNKNOWN / DEMO REQUIRED`** for raw REST endpoint specs).

### 2. Registration Process
- **Model:** **Sales-assisted trial & demo model** (`https://www.pockethrms.com/` / `https://www.pockethrms.com/support/`). While CTAs advertise *"Start Free Trial"* and *"Book a Free HR Software Demo"*, submitting the public form routes to sales consultation before sandbox/tenant credentials are issued (no unassisted instant workspace creation).
- **Documented Public Form Fields:** Full Name (First Name / Last Name), Work Email Address, Mobile/Phone Number, and Company Name (plus optional employee headcount slab).

### 3. Company Onboarding
- **Documented Cloud Setup (`https://docs.pockethrms.com/faqs/cloud-portal`):** Publicly documented path under `Cloud Configuration -> Organization -> Company Setup -> New Company` for creating company profiles, financial years, statutory identifiers (PF/ESI/PT/PAN/TAN), branches, departments, shift masters, salary components, and Excel bulk imports, supported by Pocket HRMS implementation specialists.

### 4. Tenant Configuration
- **Documented Configurability:** Multi-company switching under a centralized Cloud Portal dashboard, customizable master fields via `Settings -> HR -> Configuration Fields` and `Form Master` (User Defined Fields / UDFs), ESS visibility settings (`Cloud Portal -> ESS Settings -> Profile Info`), role-based admin/manager permissions, and enterprise SSO options.

### 5. Organization Setup
- **Documented Hierarchy (`docs.pockethrms.com`):** Multi-company / legal entity creation (`Company Setup -> New Company`), branches/work locations (with PT state & geofence coordinates), categories, departments, designations, grades, cost centers (`Settings -> HR`), and dynamic visual **Organization Chart** (`ESS Portal -> Profile -> Organization Chart`).

### 6. Employee Creation
- **Publicly Documented 6-Step Employee Wizard (`https://docs.pockethrms.com/hr-and-admin-portal/cloud-configuration/employee-management/new-employee`):**
  - **Navigation:** `Cloud Portal -> Employee -> Employee List -> Employee Wizard`.
  - **Steps 1–2:** Open Employee List and launch Employee Wizard (displays *"Last Employee Code"* helper).
  - **Step 3 — Basic Details:** Mandatory fields (`*`) documented as **Employee Code**, **First Name**, **Last Name**, **Gender**, **Category**, **Prof.Tax Location**, **Date Of Birth**, **Date of Joining**, and **Metro/Non-Metro (TDS)**.
  - **Step 4 — Employee Details (Statutory & Employment):** **Department**, **Designation**, **Branch**, **Grade**, **Confirmation Period (Month)**, **PF Account No.**, **UAN Number**, and **PAN/GIR No. (TDS)**.
  - **Step 5 — Personal & Bank Details:** **Personal Email ID**, **Phone**, Address lines, **Blood Group**, **Bank Account Number**, and **Bank Branch Code**.
  - **Step 6 — User Defined Fields (UDF):** Organization-specific custom fields -> Finish.
- **Bulk Import:** `Cloud Portal -> Employee -> Import` with downloadable sample Excel templates for mass profile creation and updates.

### 7. Employee Profile
- **Publicly Documented Tabs (`docs.pockethrms.com`):**
  - **Basic / Employee Details Tab:** Organizational mapping, joining/confirmation dates, grade, branch, department, designation.
  - **Personal Details Tab:** Contact info, residential/correspondence addresses, blood group, bank account number, and bank branch/IFSC code.
  - **Statutory & Tax Settings:** PAN, UAN, PF account, ESI, PT location, Metro/Non-Metro TDS flag.
  - **Other Details Sub-Tabs (ESS & Cloud):** **Family** (dependents), **Academic** (education), **Nominee**, **Emergency Contacts**, and **Employee History** (prior employment).
  - **Employee Documents Tab:** `Profile -> Employee Documents -> Upload New Document` for compliance/identity files, plus `Approval Matrix` tab per employee.

### 8. Recruitment
- **Hire V2 / Recruitment V2 (`https://www.pockethrms.com/recruitment-management-system/` & `docs.pockethrms.com`):** Career portal publishing, configurable hiring pipelines (`Cloud -> Settings -> Recruitment V2 -> Job Stages`), custom candidate evaluation forms (`Form Builder`), resume management, multi-round interview scheduling & email templates, requisition/offer approval matrices (Sequential, Parallel, or Any-One), and offer letter generation.

### 9. Preboarding
- **Pre-Joining Milestones (`Cloud -> Settings -> Recruitment V2 -> Onboarding Templates`):** Automated preboarding email milestones and candidate tasks triggered relative to Date of Joining, digital document submission prior to Day 1, and recruiter progress tracking.

### 10. Onboarding
- **Checklists & Probation (`ESS Portal -> Hire V2 -> Candidates -> Onboarding Checklist`):** Department/IT/asset handover checklists linked to job stages, automated nudge notifications, final Employee Code assignment & ESS activation email dispatch, digital letter templates, and structured Probation Confirmation workflows (`ESS -> Confirmation -> ManagerApproval / ConfirmationHRApproval`). (Native built-in e-sign vs third-party e-sign gateway specifics: **`PARTIAL`**, external e-sign connectors used where legally mandated.)

### 11. Attendance
- **Multi-Modal & Touchless Face AI (`https://www.pockethrms.com/attendance-management-system/`):** Biometric hardware sync, web/ESS punch, mobile GPS geo-tagging & geofenced worksite check-ins, field route tracking, and **smHRty IDentify™** AI facial recognition & tablet kiosk mode with liveness/anti-spoofing (3-angle employee face enrollment — center, left, right — routed to HR for approval).
- **Controls:** Missing-punch tracking, `Attendance Regularization` requests via ESS/Mobile App (` Pocket HRMS 2.0`), and monthly attendance locking prior to payroll.

### 12. Leave
- **Leave Engine (`https://www.pockethrms.com/leave-management-system/` & `docs.pockethrms.com`):** Custom leave definitions (`Leave -> Leave Definition`), accrual & credit rules, carry-forward/lapse & leave encashment, branch-wise/optional holidays, configurable sandwich/clubbing rules, and post-approval leave revocation workflows.

### 13. Shift Management
- **Documented Shift & Roster Tools (`docs.pockethrms.com`):** Shift master (`Settings -> Attendance -> Shift Details`), `Auto Shift Detect` including night/cross-midnight shift handling, manager `Roaster Management` in ESS + bulk `Roster Import` in Cloud Portal, conditional Overtime (`Settings -> Attendance -> OT` and `OT Entry Multi`), and automated/mobile-approved `Comp Off Credit` utilities.

### 14. Payroll
- **Cloud Payroll (`https://www.pockethrms.com/payroll-software/`):** Configurable earnings/deductions & CTC structures, pre-payroll checks, payroll run preview & lock, automated retroactive arrears calculation, employee loans & EMI tracking in ESS, expense reimbursements, bank transfer file/payout integration, and integrated Full & Final (F&F) transaction processing.

### 15. Statutory Compliance (India)
- **Verified Native Coverage (`https://www.pockethrms.com/payroll-software/` & `docs.pockethrms.com`):**
  - **EPF & EPS:** Automated PF/EPS ceiling & split computation with EPFO ECR file generation.
  - **ESI:** Wage-threshold tracking and monthly employee/employer contribution statements.
  - **State PT:** Multi-state PT location slab deductions mapped directly from Step 3 of the Employee Wizard.
  - **TDS (Old vs New Regime), Form 16 & Form 24Q:** Old vs New regime tax calculator & ESS investment declarations, quarterly Form 24Q e-TDS generation (`Income Tax -> eTDS`), and annual Form 16 distribution via ESS.
  - **Gratuity, Bonus, LWF & Minimum Wages:** Category-wise Payment of Gratuity Act calculations, *"0-click auto bonus workflow"* accruing `(Earned Basic + Earned DA) × 8.33%` under the Payment of Bonus Act, state-wise periodic LWF deductions, and state minimum wage / 50% wage-code structuring support.

### 16. Performance Management
- **Native PMS:** Monthly, quarterly, half-yearly, or annual appraisal cycles; KRA/KPI scorecards (predefined or employee-driven) & OKR alignment; continuous feedback; 360-degree reviews (self, manager, peer); bell-curve normalization; payroll increment linkage; and PIP tracking.

### 17. Learning Management
- **Built-in Training Tracker + Talent LMS Integration (`VERIFIED - ADDON/INTEGRATION`):** Pocket HRMS includes an internal Training schedule/trainer tracking module and documents a dedicated integration with **Talent LMS** (`docs.pockethrms.com/integrations/talent-lms`) for full e-learning course delivery, assessments, and completion sync.

### 18. Employee Self-Service (ESS)
- **ESS Portal, Mobile 2.0 & smHRty Chatbot (`https://www.pockethrms.com/employee-self-service-portal/` & `https://www.pockethrms.com/hr-chatbot/`):** Web ESS + Android/iOS mobile app featuring **smHRty** conversational AI HR chatbot (leave applications, balance checks, payslip downloads) and **smHRt searcHR** global dashboard search; tax worksheets, payslips, Form 16, loan ledger, reimbursements, and internal employee Helpdesk ticketing.

### 19. Employee Exit
- **Exit & FnF Module (`https://docs.pockethrms.com/module-guides/exit-and-fnf-settlement-module`):** ESS resignation submission (`ESS -> Employee -> Exit`), manager/HR multi-stage approval, notice period shortfall/buyout calculation, multi-department no-dues clearance checklists, exit interviews, Cloud Payroll exit transaction (`Cloud -> Payroll -> Transaction -> Exit`) for F&F settlement register generation, and relieving/experience letters.

### 20. Reports
- **Analytics & Custom Report Builder (`docs.pockethrms.com`):** 50+ built-in statutory, payroll, and HR reports; dedicated Custom Report Builder at `Cloud -> Analytics -> Reports -> HR -> Custom Report` plus enterprise report designer; Excel, PDF, and CSV exports. (Automated email report scheduling specifics: **`PARTIAL`**, documented primarily as on-demand/dashboard analytics with WhatsApp/email alert triggers.)

### 21. Integrations
- **Ecosystem:** One-click **Tally** accounting/JV integration, SAP/QuickBooks connectors, biometric attendance devices, bank payout integration, **Talent LMS**, direct **WhatsApp** employee notifications & payslip delivery, enterprise SSO/SAML, and API/webhook extensibility (public REST API reference not openly hosted; Slack/MS Teams native bot specifics less documented than WhatsApp -> **`PARTIAL`** for Slack/Teams).

### 22. Workflow Automation
- **Approval Matrix Engine (`docs.pockethrms.com`):** Employee- and module-level Approval Matrices (Priority 1, Priority 2+ sequential, parallel, or any-one routing in Recruitment V2, Leave, Attendance, TDS, Confirmation, and Exit), automated email/WhatsApp reminders, and pending-approval tracking dashboards (granular time-based auto-escalation SLA rules across all modules: **`PARTIAL`**).

---

## Competitor 9: Zimyo (`zimyo.com`)

### 1. Official Product Documentation (Domains & Help Portals)
- **Primary Domain & Machine-Readable Index:** `https://www.zimyo.com/` and `https://www.zimyo.com/llms.txt` (lists all 60+ modules, products, and AI agents as of Zimyo 3.0), plus regional sites (`zimyo.me`, `zimyo.us`) and `https://www.zimyo.com/guides/`.
- **Application & Support Channels:** `app.zimyo.com` (customer tenant login) and `support@zimyo.com` / `https://www.zimyo.com/about/contact-us/`.
- **Public Knowledge Base / API Portal:** In-app help documentation and REST API / webhook reference specifications are gated behind authenticated customer onboarding (**`PARTIAL`** public documentation).

### 2. Registration Process
- **Model:** **Demo-gated sales onboarding** (`https://www.zimyo.com/demo/`). No instant self-serve free trial workspace signup is publicly exposed; pricing tiers are published at `https://www.zimyo.com/pricing/`, and prospective customers book a personalized demo.
- **Documented Public Form Fields (`/demo/`):** Business Email Address (corporate domain), Country Code & Phone Number, Name, and Company/Headcount profiling details.
- **Post-Demo Tenant Provisioning Screens:** **`UNKNOWN / DEMO REQUIRED`**.

### 3. Company Onboarding
- **Implementation Flow:** Assisted onboarding with Zimyo implementation specialists configuring legal entities, statutory rules, approval workflows, and historical data imports, augmented in Zimyo 3.0 by AI onboarding agents.
- **Internal First-Run Admin Setup Wizard Screens:** **`UNKNOWN / DEMO REQUIRED`**.

### 4. Tenant Configuration
- **Verified Capabilities (`https://www.zimyo.com/llms.txt`):** Multi-entity Org Manager under one master account, SOC 2 Type II / ISO 27001 / GDPR security controls, entity- and location-scoped Role-Based Access Control (RBAC), multi-currency/global payroll support (40+ countries), custom forms/policies (`https://www.zimyo.com/hr-software/policy-management/`), and SSO/SAML configuration.
- **Internal White-Labeling / UI Theme Controls:** **`UNKNOWN / DEMO REQUIRED`**.

### 5. Organization Setup
- **Org Structure (`https://www.zimyo.com/hr-software/employee-management/`):** Multi-legal-entity and subsidiary management, business units, branches/geographical locations, departments, designations, grades, cost centers, and an interactive auto-updating **Organizational Chart** visualizing reporting chains across entities.

### 6. Employee Creation
- **Creation Paths:**
  1. **ATS-to-Onboarding-to-Core-HR Pipeline:** Selected candidates flow automatically from Zimyo Recruit into Preboarding/Onboarding and Core HR without duplicate entry (`https://www.zimyo.com/hr-software/employee-onboarding/`).
  2. **Bulk Import:** Excel/CSV bulk upload templates for both candidate batches and Core HR employee master migration.
  3. **Manual Admin Creation:** **Exact authenticated form step count, exact field count, and inline validation rules are `UNKNOWN / DEMO REQUIRED`**.

### 7. Employee Profile
- **Verified Profile Domains (`https://www.zimyo.com/hr-software/employee-management/` & `document-management/`):** Personal & contact records, employment/entity/org-chart mapping, statutory & tax details (PAN, Aadhaar, UAN/PF, ESIC), bank payout details, assigned company assets (`asset-management/`), compensation & loan history, and digital Document Management repository.
- **Exact Authenticated UI Tab Order & Field Counts:** **`UNKNOWN / DEMO REQUIRED`**.

### 8. Recruitment
- **Zimyo Recruit / ATS (`https://www.zimyo.com/recruitment-management-software/`):** Dedicated sub-modules for **Requisition Management** (`/requisition-management/`), **Applicant Tracking System** (`/applicant-tracking-system/`), and **Candidate Management** (`/candidate-management/`), covering multi-channel job postings, career portal, AI resume parsing & screening, interview scheduling/feedback, and digital offer letter generation.

### 9. Preboarding
- **Pre-Joining Workflows (`https://www.zimyo.com/hr-software/employee-onboarding/`):** Triggered immediately upon offer acceptance; sends welcome communications, digital compliance/statutory enrollment forms, background verification document collection, policy acknowledgments, and digital onboarding kits prior to Day 1.

### 10. Onboarding
- **Employee Onboarding & AI Agent (`https://www.zimyo.com/onboarding-ai-agent/`):** Structured Day-1 checklists, IT & physical asset provisioning (`asset-management/`), paperless document collection with e-signatures, **Employee Onboarding AI Agent** guidance, and probation period tracking with evaluation milestones and automated confirmation/extension letter generation.

### 11. Attendance
- **Multi-Modal Capture (`https://www.zimyo.com/hr-software/attendance-management-system/`):** Pre-built integration with 200+ biometric and face-recognition hardware device families (ZKTeco, eSSL, Matrix, Realtime), web clock-in, and mobile app check-in.
- **Field & Fraud Controls:** GPS geofencing & geo-tagging, mobile selfie verification to prevent buddy punching, **offline mobile punch-in** with automatic sync when connectivity resumes, missing-punch alerts, attendance regularisation workflows, and payroll-cutoff attendance locking.

### 12. Leave
- **Leave Management (`https://www.zimyo.com/hr-software/attendance-management-system/`):** Custom leave types, accrual/credit and pro-rata rules, carry-forward and encashment configurations, entity/location-wise and optional holiday calendars, configurable sandwich/clubbing leave rules, and real-time LOP sync with payroll.

### 13. Shift Management
- **Rostering & Overtime (`https://www.zimyo.com/payroll-software/overtime-and-incentives/`):** Fixed, flexible, and rotational shift masters, multi-timezone & night/cross-midnight shift configurations, roster scheduling, comp-off rules, and automated Overtime & Incentives calculation flowing directly into payroll runs.

### 14. Payroll
- **Payroll & AI Agent (`https://www.zimyo.com/payroll-software/payroll-automation/` & `https://www.zimyo.com/payroll-ai-agent/`):** Configurable CTC structures & components, automated 3-step/few-click payroll run with **Payroll AI Agent** pre-validation checks, preview & lock, retroactive arrears calculation, policy-driven employee loans & advances with statutory EMI deduction caps, expense & travel desk reimbursements (`expense-management/`, `travel-desk-management-software/`), direct **RazorpayX** bank payouts, and automated F&F settlement.

### 15. Statutory Compliance (India)
- **Verified Native Coverage (`https://www.zimyo.com/payroll-software/statutory-compliance/` & `https://www.zimyo.com/guides/minimum-wages/`):**
  - **EPF & EPS:** Automated employee/employer PF & EPS split calculations against wage ceilings with monthly challan/ECR outputs.
  - **ESI:** Automatic wage-ceiling eligibility checks and monthly ESIC contribution deductions.
  - **State PT:** Multi-state PT slab calculations and state-wise challan/audit reports.
  - **TDS (Old vs New Regime), Form 16 & Form 24Q:** ESS investment declarations supporting both Old and New tax regimes, Form 12BA & one-click **Form 16** generation, and quarterly **Form 24Q** (Annexure I & II) TDS data compilation.
  - **Gratuity, Bonus, LWF & Minimum Wages:** Payment of Gratuity Act & Payment of Bonus Act computations, state-specific periodic LWF deductions (configurable inside/outside CTC), and state/city-wise **Minimum Wages** structure mapping.

### 16. Performance Management
- **Zimyo Performance (`https://www.zimyo.com/performance-management-software/`):** Dedicated modules for **OKR Software** (`/okr-software/`), **Performance Reviews (KRA/KPI)** (`/performance-reviews/`), **Continuous Feedback** (`/employee-feedback-software/`), and **Compensation Management** (`/compensation-management/`), including 360-degree reviews, bell-curve normalization, 9-box talent grids, appraisal-linked increments, and PIP remediation tracking.

### 17. Learning Management
- **Native LMS — Zimyo Learn (`https://www.zimyo.com/learning-management-system/`):** Native LMS module supporting course creation/delivery, skill-gap analysis, competency mapping, structured learning paths, and assessments.

### 18. Employee Self-Service (ESS)
- **ESS, Mobile & Zim AI (`https://www.zimyo.com/hr-software/employee-self-service/` & `https://www.zimyo.com/hr-ai-agent/`):** Web ESS and iOS/Android mobile apps, **Zim AI** and **Helpdesk AI Agent** (`https://www.zimyo.com/helpdesk-ai-agent/`) capable of answering policy/balance queries, generating letters, and raising requests via natural language, tax declarations, payslip downloads, expense/travel claims, and full HR/IT **Helpdesk Management** (`https://www.zimyo.com/hr-software/helpdesk-management/`).

### 19. Employee Exit
- **Employee Offboarding (`https://www.zimyo.com/hr-software/employee-offboarding/`):** Digital resignation submission & multi-level approvals, automated notice period buyout / unserved shortfall calculation, IT access revocation & multi-department asset clearance checklists, customizable exit interview surveys, F&F payroll settlement integration, and automated relieving/experience letter generation.

### 20. Reports
- **Analytics & Scheduled Reporting:** 100+ pre-built HR, attendance, statutory, and payroll report templates; custom report builder with field selection and advanced filters; auto-scheduled recurring email reports; exports to Excel, PDF, and CSV. (Exact authenticated custom report builder screen layout: **`UNKNOWN / DEMO REQUIRED`**.)

### 21. Integrations
- **Ecosystem & MCP (`https://www.zimyo.com/integrations/` & `https://www.zimyo.com/zimyo-mcp/`):** Accounting/ERP sync (Tally), direct salary/vendor bank payouts (**RazorpayX**), e-signatures, SSO/SAML (Okta, Microsoft Entra ID/Azure AD, Google, OneLogin), collaboration apps (**Slack**, **Microsoft Teams**, **WhatsApp**), REST APIs & event-driven Webhooks, and **Zimyo MCP** (Model Context Protocol server allowing role-scoped AI assistants to query Zimyo). (Public standalone OpenAPI endpoint docs: **`UNKNOWN / DEMO REQUIRED`**.)

### 22. Workflow Automation
- **Workflow Management (`https://www.zimyo.com/hr-software/workflow-management/`):** Configurable multi-stage approval chains across HR/payroll/expenses/ATS, conditional routing rules, automated check-in/approval nudges and reminders, and Helpdesk/workflow SLA tracking with escalations.

---

## Competitor 10: PeopleStrong (`peoplestrong.com`)

### 1. Official Product Documentation (Domains & Help Portals)
- **Primary Domain & Interactive Tours:** `https://www.peoplestrong.com/` and public self-guided interactive product walkthroughs (e.g., `https://www.peoplestrong.com/mea/product-module-interactive-demos/`).
- **Developer API Documentation Portal:** `https://api-docs.peoplestrong.com/` and `https://www.peoplestrong.com/integrations/` — documents PeopleStrong's **Inbound**, **Outbound**, and **Transactional** REST API architecture and webhooks, though live endpoint schemas/credentials are provisioned to privileged customers/partners via `Integrations@peoplestrong.com` (**`PARTIAL`** public documentation).
- **Tenant Portals:** `https://portal.peoplestrong.com` / Alt Worklife web & mobile app (in-app help guides require customer authentication).

### 2. Registration Process
- **Model:** **Demo-gated enterprise consultation** (`/get-in-touch` / `https://www.peoplestrong.com/mea/get-in-touch/`), paired with gated/ungated interactive module tours. No self-serve instant workspace creation exists.
- **Documented Public Form Fields (`/get-in-touch`):** First Name (`*`), Last Name (`*`), Business Email (`*`), and Country (`*` dropdown), plus enterprise consultation scoping.
- **Internal Tenant Provisioning Screens:** **`UNKNOWN / DEMO REQUIRED`**.

### 3. Company Onboarding
- **Implementation Flow:** Enterprise implementation & advisory-led deployment covering multi-entity Org Bind blueprinting, ERP/SAP/Workday integration setup, Extensibility Suite custom forms/rules, statutory payroll configuration, and historical data migration.
- **Internal Provisioning Console UI:** **`UNKNOWN / DEMO REQUIRED`**.

### 4. Tenant Configuration
- **Verified Capabilities (`https://www.peoplestrong.com/core-hr-software/`):** Multi-tenant SaaS architecture with **No-Code/Low-Code Extensibility Suite** (custom fields, forms, validation rules propagated uniformly across Recruitment, Onboarding, Core HR, and Exit), corporate branding/theme customization, entity-segmented Role-Based Access Control (RBAC), SOC 2 / ISO 27001 / GDPR compliance, and independent policy/rule engines per tenant segment.

### 5. Organization Setup
- **Enterprise Org Bind (`https://www.peoplestrong.com/core-hr-software/`):** Multi-legal-entity conglomerate hierarchies, Org Units, business units, worksites/locations, departments, designations/positions, grades/bands, cost centers, and visual Org Chart — all exposed as standard REST API filter dimensions (`Entity`, `Org Unit`, `Worksite`, `Employee ID`).

### 6. Employee Creation
- **Creation Paths:**
  1. **Alt Recruit & Onboarding Auto-Sync:** Candidates selected in Alt Recruit and processed through Onboarding automatically populate Core HR / Alt Worklife as a single source of truth (`https://www.peoplestrong.com/employee-onboarding-software/`).
  2. **Bulk Upload & Inbound API / ERP Sync:** High-volume batch onboarding imports and Inbound REST API / SFTP sync with SAP/Workday/Oracle.
  3. **Manual Admin Creation:** **Exact authenticated UI wizard step count, field count, and unpublished field validation rules are `UNKNOWN / DEMO REQUIRED`**.

### 7. Employee Profile
- **Alt Worklife Single Source of Truth (`https://www.peoplestrong.com/human-capital-management-software/`):** Professional & personal details, Org Bind hierarchy & career history, statutory & tax identifiers, banking details, goals/OKRs & talent profile, skills/learning records, custom Extensibility Suite fields, and digital document vault.
- **Exact Authenticated UI Tab Order & Field Counts:** **`UNKNOWN / DEMO REQUIRED`**.

### 8. Recruitment
- **Alt Recruit (`https://www.peoplestrong.com/talent-acquisition-software/`):** End-to-end AI-powered Talent Acquisition & ATS featuring job requisitions, career site & multi-channel sourcing, AI resume parsing, AI candidate-role matchmaking & fitment scoring, interview scheduling & panel assessments, CTC simulation, and automated digital offer rollout.

### 9. Preboarding
- **Pre-Day-1 Journey (`https://www.peoplestrong.com/employee-onboarding-software/`):** Activates upon offer acceptance with a dedicated candidate welcome portal displaying joining-day countdowns, pending tasks, digital document uploads, background verification integration, introductory company assets, and **Day-1 "Onboarding Passes"** to curb pre-joining attrition.

### 10. Onboarding
- **Enterprise Digital Onboarding (`https://www.peoplestrong.com/employee-onboarding-software/`):** Paperless virtual/remote and bulk onboarding workflows, entity- and role-specific compliance forms with digital e-signatures, IT/admin/asset task checklists, zero-touch Core HR profile activation, and DIY-configured probation review & confirmation workflows.

### 11. Attendance
- **Multi-Modal Capture (`https://www.peoplestrong.com/mea/workforce-management-software/` & `human-capital-management-software/`):** Biometric device sync (via Inbound REST APIs), restricted office IP / Wi-Fi clock-ins, web punch, and one-tap mobile attendance.
- **Facial Recognition & Geofencing:** AI touchless mobile/kiosk facial recognition to eliminate buddy punching, GPS geofencing around worksites/client radiuses with entry/exit tracking and out-of-office deviation approvals, missing-punch & exception regularisation workflows, and payroll-cycle lock.

### 12. Leave
- **Leave Policy Engine:** Configurable leave types, dynamic accrual & carry-forward rules, leave encashment, regional/entity holiday calendars (including optional holidays), configurable sandwich leave policies, automated comp-off provisioning for holiday/weekly-off work, and real-time payroll synchronization.

### 13. Shift Management
- **Workforce Rostering:** Multi-shift master configurations, automated rotational and night/cross-midnight shifts for IT/manufacturing/retail/BFSI, shift allowance & late-mark/early-departure rules, overtime tracking, and real-time manager roster/availability dashboards.

### 14. Payroll
- **Payroll & Workforce Management (`https://www.peoplestrong.com/human-capital-management-software/`):** Enterprise multi-entity salary structures & flexible benefits/CTC breakups, automated punch-to-pay data ingestion, pre-payroll validation & variance/audit checks, preview & lock, retroactive arrears calculation, employee loans/advances & EMI recovery, reimbursements, bank disbursement files/payout integration, and automated F&F settlement. (Also available alongside managed India payroll outsourcing services.)

### 15. Statutory Compliance (India)
- **Verified Native Coverage (`https://www.peoplestrong.com/human-capital-management-software/`):**
  - **EPF & EPS:** Automated PF & EPS split calculations, wage-ceiling handling, and monthly EPFO ECR generation.
  - **ESI:** Gross-wage threshold eligibility and monthly ESIC contribution statements.
  - **State PT:** Location-mapped multi-state Professional Tax slab deductions and return outputs.
  - **TDS (Old vs New Regime), Form 16 & Form 24Q:** Old vs New tax regime declarations & proof-of-investment validation, quarterly **Form 24Q** TDS return data streams, and annual **Form 16** issuance.
  - **Gratuity, Bonus, LWF & Minimum Wages:** Payment of Gratuity Act & Payment of Bonus Act calculations, state-mapped periodic LWF contributions, and wage-code / state minimum wage compliance rules.

### 16. Performance Management
- **Agile Performance (`https://www.peoplestrong.com/performance-management-software/`):** Supports **OKRs**, **Balanced Scorecards (BSC)**, and **MBOs** with top-down goal cascading, continuous feedback & check-ins, 360-degree multi-rater reviews, DIY appraisal workflow configuration & auto-rating, 9-box talent grids & bell-curve calibration, compensation/increment linkage, and PIP workflows.

### 17. Learning Management
- **Native Corporate LMS — Alt Learning (`https://www.peoplestrong.com/learning-management-system/`):** Native web/iOS/Android LMS with zero-code drag-and-drop course management, SCORM support, automated grading/assessments, AI-driven personalized learning pathways tied to Individual Development Plans (IDPs) and career paths, plus out-of-the-box API connectors to third-party content ecosystems (MOOCs, Go1).

### 18. Employee Self-Service (ESS)
- **Alt Worklife SuperApp & Jinie MAAX (`https://www.peoplestrong.com/blog/introducing-indias-first-hr-chatbot-meetjinie/`):** Unified mobile (Android/iOS) and web ESS experience powered by **Jinie / Jinie MAAX** GenAI assistant & talent coach for conversational policy Q&A, leave/attendance transactions, payslip & tax worksheet access, investment declarations, internal collaboration (*Zippi*), and SLA-tracked HR service desk / Helpdesk ticketing.

### 19. Employee Exit
- **Offboarding & Separation:** Digital resignation workflows, notice period tracking & buyout/shortfall recovery calculations, multi-department & asset no-dues clearances, exit interviews & attrition analytics, automated F&F settlement computation, and relieving/experience letter generation.

### 20. Reports
- **Analytics & BI:** Cross-module operational & statutory MIS reports, custom ad-hoc report builder, predictive talent/attrition dashboards, natural-language analytics queries via **Jinie**, scheduled report deliveries, and Excel/CSV/PDF exports. (Exact authenticated report builder UI controls: **`UNKNOWN / DEMO REQUIRED`**.)

### 21. Integrations
- **Enterprise Integration Hub (`https://www.peoplestrong.com/integrations/`, `https://api-docs.peoplestrong.com/`, `https://www.peoplestrong.com/blog/hrms-integration-with-webhooks/`):** Enterprise ERP/HCM coexistence connectors (**SAP**, **Workday**, **Oracle**, Microsoft Dynamics, Tally via API/SFTP), bank payout integrations, BGV & digital e-sign gateways, SSO/SAML (Azure AD/Entra ID, Okta), **Inbound / Outbound / Transactional REST APIs** (full & incremental loads with `setMarkerDate` recovery), event-driven **Webhooks**, and chat integrations (**Microsoft Teams**, **Slack**, **WhatsApp**).

### 22. Workflow Automation
- **Zero-Code DIY Workflow Builder:** Multi-stage sequential/parallel approval matrices across hire-to-retire modules, conditional routing based on entity/org unit/grade/custom fields, automated nudges & reminders via Alt Worklife/Jinie/chat apps, and SLA timers with automated escalations.

---

---

## 4. Part II — International HRMS Competitor Profiles (Platforms 11 to 20)

## Competitor 11: Workday HCM

- **Primary Domains:** `https://www.workday.com`, `https://doc.workday.com`, `https://community.workday.com`, `https://developer.workday.com`
- **Market Tier:** Global Enterprise Cloud HCM

### 1. Official Product Documentation (`PARTIAL`)
- **Public Documentation:** Workday provides public access to the **Workday Documentation Portal** (`https://doc.workday.com/en-us/home.html`), which publishes Administrator Guides and course manuals across HCM, Time Tracking, Workday Scheduling, and Payroll. Workday also publicly hosts **Workday Web Services (WWS) SOAP API** WSDL/XSD schema directories (`https://community-content.workday.com/en-us/public/products/platform-and-product-extensions/soap-api-reference.html`), REST OpenAPI directories (`https://community.workday.com/sites/default/files/file-hosting/restapi/`), and the **Workday Developer Portal** (`https://developer.workday.com/`).
- **Customer-Gated Portals:** Full **Workday Community** (`https://community.workday.com`) resources—including customer forums, Brainstorms, Release Center deep-dives, Customer Central implementation workbooks, and authenticated sandbox API Explorers—require active customer or certified partner login (`UNKNOWN / DEMO REQUIRED` for customer-only Community articles).

### 2. Registration Process (`UNKNOWN / DEMO REQUIRED`)
- **Model:** Strictly enterprise sales-led; Workday does **not** offer a self-service public signup or instant free-trial tenant. Prospective buyers submit a lead/demo form on `workday.com` (collecting business contact information, company name, role, country, and estimated size).
- **Gated Items:** Internal Workday tenant creation, contract-to-provisioning screens, and exact field/validation counts inside Workday's internal provisioning systems are not publicly documented (`UNKNOWN / DEMO REQUIRED`).

### 3. Company Onboarding (`VERIFIED - NATIVE`)
- **Deployment Methodologies:** Workday deploys new enterprise customers via either the standard **Workday Deployment Methodology** (*Plan, Architect, Configure, Test, Deploy*) or **Workday Launch** (a pre-configured, fixed-scope rapid deployment package for mid-enterprise organizations using pre-populated Foundation Tenants and best-practice Business Process definitions).
- **Tooling:** Certified implementers migrate configuration packages and master data using **Customer Central**, Configuration Catalog, and **Enterprise Interface Builder (EIB)** workbooks. Authenticated Customer Central UI screens are partner/customer-gated (`UNKNOWN / DEMO REQUIRED`).

### 4. Tenant Configuration (`VERIFIED - NATIVE`)
- **Multi-Entity & Localization:** Single global multi-entity codebase supporting 100+ country localizations (localized name formats, national IDs, address schemas, currencies, languages, and work-council/compliance rules) within one tenant.
- **Security Architecture:** Governed by **Domain Security Policies** (data view/modify access) and **Business Process Security Policies** (who can initiate, approve, cancel, or rescind transactions). Supports **Role-Based** (inherited via Supervisory/Organization assignments), **User-Based**, **Job-Based**, **Location-Based**, **Segment-Based**, and **Intersection Security Groups**.

### 5. Organization Setup (`VERIFIED - NATIVE`)
- **Supervisory Organizations:** The core structural backbone of Workday (`Create Supervisory Organization`), representing the reporting hierarchy (`who reports to whom`), driving security inheritance, approval routing, and staffing models.
- **Additional Organization Types:** **Companies** (Legal Entities), **Cost Centers**, **Locations** (business sites with address/time-zone/geofence hierarchies), **Regions**, **Business Units**, **Matrix Organizations**, **Pay Groups**, and **Custom Organizations** (e.g., Divisions/Departments).
- **Staffing & Job Architecture:** Supports **Position Management** (strict slot/headcount control, job overlap support) and **Job Management** per Supervisory Org, backed by **Job Families**, **Job Profiles**, **Management Levels**, **Compensation Grades / Grade Profiles**, and a real-time interactive **Org Chart**.

### 6. Employee Creation (`VERIFIED - NATIVE`)
- **Hire Business Process:** Workers are onboarded via `Create Pre-Hire` and the configurable **`Hire`** Business Process (assigning Supervisory Org, Position/Job Profile, Location, Employee Type, Time Type, and Hire Date), triggering chained subprocesses (`Propose Compensation`, `Assign Pay Group`, `Edit Government IDs`, `Onboarding Setup`).
- **Effective Dating & Bulk Load:** Pervasive effective dating (past/retroactive, current, and future-dated hires) with full `Correct` and `Rescind` capabilities. High-volume bulk hiring is supported via **Inbound EIB** Excel templates and the SOAP **`Hire_Employee`** operation in Workday Web Services (`Human_Resources` WSDL). Exact tenant-configured required field counts vary by country and BP definition (`UNKNOWN / DEMO REQUIRED`).

### 7. Employee Profile (`VERIFIED - NATIVE`)
- **Worker Model:** Unified **Worker** object covering both `Employees` and `Contingent Workers`, maintaining a continuous person record across internal transfers, international assignments, terminations, and rehires.
- **Extensibility & History:** Supports **Custom Fields**, **Custom Objects** (multi-instance and effective-dated), and **Calculated Fields**. Maintains an immutable, effective-dated **Worker History** timeline of every Business Process event and stores personnel files under **Worker Documents** with configurable Document Categories and security domains.

### 8. Recruitment (`VERIFIED - NATIVE`)
- **Workday Recruiting:** Native end-to-end ATS built directly on the HCM data model.
- **Capabilities:** Position/headcount-linked **Job Requisitions**, branded external and internal **Career Sites**, **Candidate Pools** & Prospect CRM, resume parsing, multi-interviewer scheduling & **Interview Scorecards**, background check Cloud Connect integrations, and configurable **Offer** Business Processes with e-signature that transition candidates directly into `Ready for Hire` without duplicate data entry.

### 9. Preboarding (`VERIFIED - NATIVE`)
- **Candidate Home / Pre-Hire Portal:** Prior to Day 1, accepted candidates receive restricted access (Candidate Home / Pre-Hire security group) to complete personal/contact details, government IDs, payment elections (bank direct deposit), tax withholding forms, and Day-0 compliance tasks orchestrated via Workday Onboarding and **Workday Journeys**.

### 10. Onboarding (`VERIFIED - NATIVE`)
- **Onboarding & Workday Journeys:** Orchestrates cross-departmental onboarding checklists, welcome content, key contacts/buddies, document acknowledgments, and **Probation Period** tracking (`Manage Probation Period` task with automated end-of-probation review reminders).
- **IT & Asset Provisioning:** Workday triggers automated account provisioning and equipment tickets via **SCIM / Identity Provider connectors** (Okta, Microsoft Entra ID, SailPoint) and ITSM integrations (ServiceNow, Jira) rather than acting as a first-party device MDM.

### 11. Attendance (`VERIFIED - NATIVE`)
- **Workday Time Tracking:** Supports web time entry, mobile check-in/check-out on iOS/Android, **Workday Time Clock** web/tablet kiosk interfaces, and high-volume third-party physical biometric/badge terminal ingestion via `Import_Time_Clock_Events` APIs.
- **Geofencing & Controls:** Administrators define circular **Geofences** (latitude, longitude, radius in meters) on **Time Entry Templates** (`doc.workday.com`); mobile check-in validates coordinates locally on-device (preserving privacy without continuous background tracking) and blocks out-of-zone punches. Includes automated time calculation/exception tags, manager bulk approval, and pay-period **Lock** controls.

### 12. Leave (`VERIFIED - NATIVE`)
- **Workday Absence Management:** Unified with Time Tracking and Payroll. Supports **Time Off Plans** (PTO, Vacation, Sick, Casual/Earned Leave) and **Leaves of Absence** (FMLA, Maternity/Paternity, Sabbatical, Long-Term Disability).
- **Rules Engine:** Configurable multi-tier accrual schedules, proration on hire/termination, carryover limits with expiration dates, balance minimums/caps, cascading absence balances, and regional **Holiday Calendars** automatically reflected on worker schedules and timesheets.

### 13. Shift Management (`VERIFIED - NATIVE`)
- **Workday Scheduling & Labor Optimization:** First-party workforce scheduling SKUs allowing managers to build, validate, and publish shifts matched against worker qualifications, availability preferences, fatigue/labor laws, and AI-forecasted labor demand (**Labor Optimization**).
- **Shift Rules:** Includes **Open Shift Board**, mobile shift swapping, cross-midnight shift splitting/attribution, actual-time **Shift Differential** calculations (tagging hours worked within night/weekend premium windows in Time Tracking), and configurable daily/weekly/consecutive-day overtime rules.

### 14. Payroll (`PARTIAL`)
- **Native Payroll Engines:** **Workday Payroll** delivers native in-house gross-to-net payroll calculation engines only in select countries—historically **United States, Canada, United Kingdom, France, and Australia** (with staged native rollouts in select additional markets). Native Payroll supports automated **Retroactive Payroll** (back to `No Retro Processing Prior To` / NRPPT dates), **Off-Cycle** manual/bonus/correction runs, continuous pre-payroll audit alerts, and termination final pay.
- **Global & India Coverage:** Workday does **not** have a native India gross-to-net payroll engine. In India and 100+ other countries, Workday relies on **Workday Global Payroll Connect (GPC)** / **Cloud Connect for Third-Party Payroll** (certified bi-directional connectors to partners such as ADP, CloudPay, Ramco, Deel, and TMF Group) while pulling external pay results and payslips back into Workday for unified reporting and GL accounting.

### 15. Statutory Compliance (`PARTIAL`)
- **Global Native Markets:** Full statutory tax withholding, social contributions, garnishments, and regulatory filings in native Workday Payroll jurisdictions (e.g., US federal/state/local tax & W-2, UK PAYE/NI/RTI, Canada CRA/ROE, France DSN, Australia STP).
- **India Localization:** Workday HCM supports Indian worker demographic schemas, national IDs (PAN, Aadhaar, UAN format tracking), and local leave/holiday rules, **but Indian payroll statutory calculations and filings (EPF, ESI, PT, TDS, LWF, Gratuity, Form 16)** are handled externally via **Global Payroll Connect** partner engines (`VERIFIED - ADDON/INTEGRATION` for India).

### 16. Performance Management (`VERIFIED - NATIVE`)
- **Workday Talent Optimization:** Cascading organizational & individual **Goals**, ongoing **Check-Ins**, **Anytime Feedback** & **360-Degree Feedback** requests, configurable annual/mid-year **Performance Reviews**, and **Talent & Performance Calibration** (configurable `n`-box / 9-box matrices with drag-and-drop calibration).
- **Compensation & PIP Integration:** Ratings feed natively into **Workday Advanced Compensation** merit, bonus, and equity review grids; formal **Disciplinary Action / Performance Improvement Plan (PIP)** processes are supported within Talent/Core HCM workflows.

### 17. Learning Management (`VERIFIED - NATIVE`)
- **Workday Learning:** Native enterprise LMS built into Workday HCM and **Workday Skills Cloud**.
- **Capabilities:** Hosts digital courses (SCORM, AICC, xAPI, video, documents), instructor-led training (ILT/vILT) with waitlist & roster management, automated **Learning Campaigns** for mandatory compliance onboarding and recurring recertifications, peer-shared content, and AI-driven skill-gap learning recommendations.

### 18. Employee Self-Service (`VERIFIED - NATIVE`)
- **Web & Mobile ESS:** Responsive web portal and native **Workday Mobile App** (iOS/Android) enabling workers to view/update personal info, emergency contacts, tax elections, and bank accounts (with BPF approval routing), view native or GPC-imported **Payslips** and year-end tax forms, enroll in **Benefits** (Open Enrollment & Life Events), request time off, check in/out, and generate employment verification letters via **Workday Document Generation** + **Workday Assistant** conversational UI.

### 19. Employee Exit (`VERIFIED - NATIVE`)
- **`Terminate Employee` Business Process:** Captures Primary/Secondary Termination Reasons, voluntary vs. involuntary classification, **Regrettable** indicator, **Eligible for Rehire** status, Last Day of Work, Pay Through Date, notice period, and severance details.
- **Offboarding Orchestration:** Automatically revokes Workday access at midnight on the termination effective date, reassigns open tasks/subordinates, triggers exit questionnaires/surveys, initiates asset-recovery checklists and SCIM/IdP account deprovisioning, and routes final pay / PTO payout inputs to native Payroll or GPC partners.

### 20. Reports (`VERIFIED - NATIVE`)
- **Workday Report Writer:** Native operational and analytical reporting engine supporting **Simple, Advanced, Matrix, Composite, Trending, Search, and Transposed** report types powered by Calculated Fields and real-time object security.
- **Analytics & Delivery:** **Workday Prism Analytics** ingests and blends external third-party datasets (e.g., global payroll or CRM data) with Workday HCM data; **Workday People Analytics** surfaces automated trend narratives. Reports support scheduled delivery, interactive dashboards, **Reports-as-a-Service (RaaS)** REST/JSON/XML endpoints, and **Excel, PDF, and CSV** exports.

### 21. Integrations (`VERIFIED - NATIVE`)
- **Integration Tooling:** **Enterprise Interface Builder (EIB)** for no-code inbound/outbound file & SFTP integrations, **Workday Studio** (Eclipse-based IDE for complex enterprise orchestration), and **Workday Cloud Connect** pre-built vendor connectors.
- **Ecosystem & APIs:** Native GL journal posting to Workday Financial Management or external ERPs (SAP, Oracle, NetSuite), ISO 20022/ACH/BACS payment settlement, native **DocuSign & Adobe Sign** e-signature steps inside Business Processes, SAML 2.0/OIDC SSO & **SCIM** provisioning, Event Notifications/webhooks, and public **SOAP (Workday Web Services)**, **REST APIs**, **Workday Graph API (GraphQL)**, and **Workday Extend**.

### 22. Workflow Automation (`VERIFIED - NATIVE`)
- **Business Process Framework (BPF):** Workday's core transaction workflow engine governing hundreds of pre-built HR events (`Hire`, `Change Job`, `Request Compensation Change`, `Request Time Off`, `Terminate`).
- **Routing & Controls:** Supports multi-branch **Condition Rules** (boolean/calculated-field expressions), sequential and parallel **Approvals** & **Approval Chains** up the Supervisory hierarchy or to specialized Security Groups, consolidated approvals, To-Do tasks, embedded integrations/documents, automatic due-date reminders, **Delegations**, **Escalations**, and full `Correct` / `Rescind` audit history.

---

## Competitor 12: SAP SuccessFactors

- **Primary Domains:** `https://www.sap.com/products/hcm.html`, `https://help.sap.com/docs/SAP_SUCCESSFACTORS_HXM_SUITE`, `https://api.sap.com`
- **Market Tier:** Global Enterprise Cloud HCM / HXM Suite

### 1. Official Product Documentation (`VERIFIED - NATIVE`)
- **Public Documentation:** SAP publishes comprehensive, un-gated implementation guides, administration manuals, data model specifications, release notes ("What's New Viewer"), and country localization guides on the **SAP Help Portal** (`https://help.sap.com/docs/SAP_SUCCESSFACTORS_HXM_SUITE` and `https://help.sap.com/docs/SAP_SUCCESSFACTORS_EMPLOYEE_CENTRAL_PAYROLL`), plus interactive OData v2/REST API references on the **SAP Business Accelerator Hub** (`https://api.sap.com/`).
- **Gated Portals:** Only SAP Support Launchpad (`me.sap.com`) Knowledge Base Articles (KBAs) and partner-only **SAP SuccessFactors Provisioning** backend documentation require an SAP S-User or certified partner login.

### 2. Registration Process (`PARTIAL`)
- **Self-Serve Guided Trial:** SAP offers a public **30-day Free Trial** (`https://www.sap.com/india/products/hcm/trial.html` / `https://www.sap.com/products/hcm.html`) using an SAP Universal ID registration form (collecting work email, name, company, country, phone, and relationship to SAP). The trial grants access to a **shared, pre-configured sandbox environment** with sample data and embedded WalkMe guided tours rather than a blank customer-owned production tenant.
- **Enterprise Provisioning:** Dedicated customer tenant provisioning is strictly enterprise sales-led; backend tenant creation in **SAP Provisioning** is gated to SAP/certified partners (`UNKNOWN / DEMO REQUIRED` for dedicated tenant provisioning screens and field counts).

### 3. Company Onboarding (`VERIFIED - NATIVE`)
- **Deployment Methodology:** Implemented via the **SAP Activate** methodology (*Discover, Prepare, Explore, Realize, Deploy, Run*) leveraging **SAP Best Practices for SAP SuccessFactors** pre-packaged configurations installed through the **Upgrade Center** and migrated across Preview/Production environments via **Configuration Center** (`Configuration Transport Center`).
- **Gated Backend:** Initial feature-flag activation and XML data-model uploads in **SAP SuccessFactors Provisioning** are accessible only to certified implementation partners, not customer admins (`UNKNOWN / DEMO REQUIRED`).

### 4. Tenant Configuration (`VERIFIED - NATIVE`)
- **Multi-Entity & Global Localization:** Supports 100+ country-specific **Employee Central (EC)** localizations via Country/Region-Specific Corporate and Succession Data Models (CSF)—enforcing localized national ID validations, address formats, currencies, payment bank validations, and statutory fields across global legal entities in a single instance.
- **Security Architecture:** Governed by **Role-Based Permissions (RBP)** combining **Permission Roles** (what actions/fields a user can view, edit, or import), **Dynamic Permission Groups** (attribute-driven user pools based on country, legal entity, job code, etc.), and **Target Populations** (which subset of workers/hierarchy levels the role applies to).

### 5. Organization Setup (`VERIFIED - NATIVE`)
- **Foundation & MDF Objects:** Organizational structures are modeled via effective-dated **Metadata Framework (MDF) Generic Objects** and XML Foundation Objects: **Legal Entity** (Company), **Business Unit**, **Division**, **Department**, **Location / Location Group**, **Cost Center**, **Pay Group**, **Pay Calendar**, **Pay Grade**, and **Job Classification** (with country-specific local job attributes).
- **Positions & Visual Hierarchy:** Full **Position Management** (`Position Org Chart`, headcount/FTE controls, incumbent-to-position sync, matrix relationships, and right-to-return tracking during leaves/global assignments), alongside the **Company Structure Overview** and interactive **People Org Chart**.

### 6. Employee Creation (`VERIFIED - NATIVE`)
- **Hire Wizards:** Administrators hire workers via **`Add New Employee`**, **`Add Contingent Worker`**, or **`Manage Pending Hires`** (converting candidates directly from Recruiting or Onboarding 2.0) across four sequential effective-dated sections: *Identity/Company & Event Reason*, *Personal Information*, *Job Information*, and *Compensation Information* (with automated rehire-detection matching).
- **Bulk Load:** High-volume historical and current employee loads are executed via **Admin Center > `Import Employee Data`** (CSV templates for Basic Import, Biographical Info, Personal Info, Employment Details, `EmpJob` Job History, Compensation, Payment Info) and **OData v2 API** upserts. Exact required field counts depend on tenant data models and country CSF rules (`UNKNOWN / DEMO REQUIRED`).

### 7. Employee Profile (`VERIFIED - NATIVE`)
- **Person & Employment Model:** **People Profile** separates the immutable `Person` entity from one or more `Employment` records—natively supporting **Concurrent Employment** (multiple active jobs), **Global Assignments** (expat home/host records), and **Pension Payouts**.
- **Extensibility, History & Documents:** Extensible via custom fields and **Custom MDF Objects / UI Portlets**; maintains full effective-dated history (`Insert New Record` vs `Make Correction`) with field-level change audit logs, plus centralized attachment/personnel document storage and retention purge policies.

### 8. Recruitment (`VERIFIED - NATIVE`)
- **SAP SuccessFactors Recruiting:** Comprises **Recruiting Management (RCM)** (ATS) and **Recruiting Marketing (RMK)** + Career Site Builder.
- **Capabilities:** Position-integrated **Job Requisitions**, multi-language SEO **Career Sites**, Candidate Relationship Management (**CRM Talent Pools** & email campaigns), AI-assisted skill matching, **Interview Central** (Microsoft Teams/Outlook integration & structured competency ratings), and configurable **Offer Approval** & e-signature offer letters feeding directly into Onboarding 2.0 / `Manage Pending Hires`.

### 9. Preboarding (`VERIFIED - NATIVE`)
- **SAP SuccessFactors Onboarding (Onboarding 2.0):** Provides an external **New Hire Portal** accessible immediately after offer acceptance (prior to Day 1) where pre-hires review welcome communications, key contacts, and recommended links, complete **Personal Data Collection** (demographics, national IDs, bank details), fill regional statutory compliance forms (e.g., US I-9/W-4, UK Starter Checklist, Australia TFN/Super), and apply e-signatures.

### 10. Onboarding (`VERIFIED - NATIVE`)
- **Lifecycle Programs:** Built natively on Employee Central MDF (`Onboarding 2.0`), automating **New Hire Onboarding**, **Internal Crossboarding** (transfers/promotions), and **Offboarding** checklists across managers, HR, IT, and assigned buddies—including **Furnish Equipment** / asset assignment tasks and **Probation Period** date tracking & expiry reminder workflows in EC.
- **IT Provisioning:** Automates user identity creation and corporate SSO/application access via **SAP Cloud Identity Services – Identity Provisioning (IPS)** using SCIM v2 connectors.

### 11. Attendance (`VERIFIED - NATIVE`)
- **SAP SuccessFactors Time Tracking:** Combines **Employee Central Time Sheet** with the **`Clock In Clock Out`** engine (`https://help.sap.com/docs/successfactors-time-tracking`).
- **Time Capture & Controls:** Supports web/mobile quick punches, **circular Mobile Geofencing** (restricting mobile clock-ins outside authorized site coordinates), external hardware biometric/RFID clock terminal integration via standard REST APIs, automatic punch-event pairing, missing-punch exception workflows, manager timesheet approval, and period lock / automatic time recalculation.

### 12. Leave (`VERIFIED - NATIVE`)
- **Employee Central Time Off:** Configurable **Time Types**, **Time Account Types** (recurring annual, permanent, or ad-hoc accounts), and Business-Rule-driven **Accrual Rules** (hire/termination proration, seniority tiers, FTE adjustments).
- **Policies & Calendars:** Supports Period-End Processing (automated **carry-over caps**, expiry windows, and leave balance payouts), accrual simulations, team absence collision calendars, and country/state-specific **Holiday Calendars** bound to employee **Work Schedules**.

### 13. Shift Management (`VERIFIED - NATIVE`)
- **Work Schedules & Time Valuations:** Native **Work Schedules** (Period, Schedule, Clock-time, and Cross-Midnight Day Models), **Shift Classifications**, and **Dynamic Shift Assignment** (automatically matching an employee's actual clock-in time against candidate shifts to assign the worked shift dynamically).
- **Premiums & Overtime:** Time Valuation rules compute **cross-midnight shifts**, **night/weekend/holiday shift differentials**, split-shift allowances, working-time account (flextime) balances, and multi-tier daily/weekly overtime pay types replicated straight to Payroll.

### 14. Payroll (`VERIFIED - NATIVE`)
- **SAP SuccessFactors Employee Central Payroll (ECP):** Cloud-hosted native gross-to-net payroll calculation engine built on SAP's proven ERP HCM payroll kernel (`help.sap.com/docs/SAP_SUCCESSFACTORS_EMPLOYEE_CENTRAL_PAYROLL`), natively localized for **~50+ countries including India (`PY-IN`)**, US, UK, Germany, Canada, Australia, China, Brazil, UAE, Singapore, etc., with **Point-to-Point (PTP)** master-data and time replication from EC.
- **Operations:** Governed by the **Payroll Control Center (PCC)** (continuous pre-payroll validation policies, anomaly alerts, and KPI variance checks), supporting full multi-period **Retroactive Accounting**, the **Off-Cycle Workbench** (bonuses, advances, corrections, reversals), and **Full & Final (F&F)** termination runs (with Payroll Connect partner integrations available for non-ECP countries).

### 15. Statutory Compliance (`VERIFIED - NATIVE`)
- **Global & Native India Payroll (`PY-IN`):** SAP delivers ongoing legal patches across ~50+ native ECP jurisdictions. For **India (`Payroll India / PY-IN`)**, ECP provides native statutory infotypes, schemas (`IN00`), and reports:
  - **Provident Fund (EPF / EPS / VPF / EDLI):** Infotype `0587` calculations, statutory ceiling vs actual basic+DA options, and **ECR** electronic return generation.
  - **Employees' State Insurance (ESI):** Infotype `0588` Subtype `0001` wage-threshold eligibility tracking (`₹21,000` gross rule), contribution periods, and challan reporting.
  - **Professional Tax (PT) & Labour Welfare Fund (LWF):** Infotype `0588` Subtypes `0002` and `0003` mapped to Indian state slabs and deduction frequencies.
  - **Income Tax (TDS), Perquisites & Gratuity:** Infotypes `0580`–`0591` covering **Old vs New Tax Regime** computation, Section 80/80C/80D declarations, HRA/LTA exemptions, Gratuity/Superannuation, **Form 16**, and **Form 24Q** e-TDS files.

### 16. Performance Management (`VERIFIED - NATIVE`)
- **Performance & Goals + CPM:** Cascading individual & team **Goal Plans**, **Continuous Performance Management (CPM)** 1:1 check-in channels & achievement tracking, configurable **Performance Review Forms**, and **360-Degree Multi-Rater Reviews**.
- **Calibration, Merit & PIP:** Dedicated **Calibration** module with interactive 9-box Performance-Potential grids and rating distribution guidelines; links natively to **SAP SuccessFactors Compensation & Variable Pay** for merit/bonus budgets and supports dedicated **Performance Improvement Plan (PIP)** templates.

### 17. Learning Management (`VERIFIED - NATIVE`)
- **SAP SuccessFactors Learning (LMS):** Full-scale enterprise LMS supporting SCORM 1.2/2004, AICC, xAPI, video/document e-learning, **Instructor-Led & Virtual ILT** (Microsoft Teams, Zoom, Webex connectors), **Curricula** & **Programs**, automated **Assignment Profiles** for regulatory compliance & recurring recertification, FDA 21 CFR Part 11 e-signatures, external learner commerce sites, and Open Content Network integrations (LinkedIn Learning, Coursera, Udemy).

### 18. Employee Self-Service (`VERIFIED - NATIVE`)
- **Web & Mobile ESS:** Responsive web experience and native **SAP SuccessFactors Mobile App** (iOS/Android) + **SAP Joule** AI copilot: employees update personal/address/emergency/bank details (triggering approval workflows), view interactive **Payslips** and year-end tax statements (including India **Form 16** / tax declarations via ESS), generate instant stamped PDFs via **EC Document Generation** (employment/address/salary verification letters), enroll in **Global Benefits** & submit Indian allowance/reimbursement claims, and manage time/leave.

### 19. Employee Exit (`VERIFIED - NATIVE`)
- **Termination & Offboarding 2.0:** Initiated via ESS Resignation or manager/HR **`Terminate`** action in EC (capturing Event Reason, Termination Date, Last Date Worked, Payroll End Date, Ok to Rehire, and automatic Position vacating / direct-report reassignment / Time Account closure).
- **Downstream Exit Actions:** Automatically triggers **Onboarding 2.0 Offboarding** workflows (knowledge-transfer meetings, **Asset Return** checklists, exit surveys), revokes SSO/app access via **SAP IPS (SCIM)**, and flows termination dates, leave encashment, notice recovery/pay, and gratuity into **ECP** for Full & Final settlement.

### 20. Reports (`VERIFIED - NATIVE`)
- **Report Center & Stories in People Analytics:** Unified **Report Center** featuring **Story Reports** (embedded SAP Analytics Cloud BI engine joining live schemas across EC, Recruiting, Onboarding 2.0, Time, Performance, Compensation, and Learning), alongside Table, Tile, and Canvas operational reports and optional **SAP SuccessFactors Workforce Analytics**.
- **Delivery & Formats:** Supports Role-Based Permission data filtering, scheduled background execution (email / SFTP delivery via Report Distributor), and export to **Excel, PDF, CSV, Word, and PPT**.

### 21. Integrations (`VERIFIED - NATIVE`)
- **Integration Stack:** Built-in **Integration Center** (low-code scheduled/event-driven SFTP, REST, CSV/XML/EDI builder) and enterprise **SAP Cloud Integration (SAP BTP Integration Suite)** with pre-packaged iFlows for **SAP S/4HANA & SAP ERP Finance/GL** cost-center and payroll journal posting.
- **Identity, E-Sign & Public APIs:** ISO 20022 / DMEE banking payment files, native **DocuSign & Adobe Sign** e-signature connectors, **SAP Cloud Identity Services** (IAS SAML 2.0/OIDC SSO + IPS **SCIM v2** provisioning), **Intelligent Services** outbound REST/event webhooks, and public **OData v2 / OData v4 APIs**, REST APIs, and SOAP **`CompoundEmployee` API** (`https://api.sap.com/`).

### 22. Workflow Automation (`VERIFIED - NATIVE`)
- **EC Workflows, Business Rules & Intelligent Services:** Visual **`Configure Business Rules`** engine (`If / Else If / Then`) dynamically selects **`wfConfig` Workflow Definitions** on any effective-dated Employee or Foundation Object change based on country, legal entity, pay grade change %, or event reason.
- **Routing & Orchestration:** Multi-step sequential/parallel **Approvers** (Role, Dynamic Group, Position, Management Hierarchy), **Contributors**, and **CC Roles**, with automatic reminders, **Escalation** chains, **Auto-Delegation**, and **Intelligent Services Center (ISC)** cross-module event flows.

---

## Competitor 13: Oracle HCM Cloud (Oracle Fusion Cloud HCM)

- **Primary Domains:** `https://www.oracle.com/human-capital-management/`, `https://docs.oracle.com/en/cloud/saas/human-resources/`
- **Market Tier:** Global Enterprise Cloud HCM

### 1. Official Product Documentation (`VERIFIED - NATIVE`)
- **Public Documentation:** Oracle provides completely public, un-gated access on the **Oracle Help Center** (`https://docs.oracle.com/en/cloud/saas/human-resources/index.html` and `books.html`) to full Implementation Guides, User Guides, Quarterly Readiness / What's New notes, OTBI Subject Area references, Country Payroll guides (including *Implementing Payroll for India* and *Administering Payroll for India*), HDL object guides, and **REST API for Oracle Fusion Cloud HCM** specifications.
- **Gated Portals:** Only **My Oracle Support (MOS)** (`support.oracle.com`) troubleshooting notes, service requests, and patch bundles require an active customer Support Identifier (CSI).

### 2. Registration Process (`UNKNOWN / DEMO REQUIRED`)
- **Model:** Enterprise sales-led (`oracle.com/human-capital-management/` Request a Demo / Contact Sales form). While Oracle publishes interactive click-through Redwood guided tours online, there is **no self-service signup for a live Oracle Fusion Cloud HCM tenant** (Oracle Cloud Free Tier covers OCI infrastructure/database, not SaaS Fusion HCM applications).
- **Gated Items:** Authenticated Oracle Cloud Console SaaS environment provisioning screens and exact internal provisioning field counts are not publicly inspectable (`UNKNOWN / DEMO REQUIRED`).

### 3. Company Onboarding (`VERIFIED - NATIVE`)
- **Functional Setup Manager & ESC:** New tenants are onboarded through **Setup and Maintenance** (Functional Setup Manager), where administrators enable HCM Offerings/Functional Areas, generate sequential implementation task lists, run the interview-driven **Enterprise Structures Configurator (ESC)** (with rollback/preview capability before committing structures), and import **Rapid Implementation** spreadsheets or Configuration Packages across Dev/Test/Prod pods. Initial OCI SaaS pod provisioning screens remain `UNKNOWN / DEMO REQUIRED`.

### 4. Tenant Configuration (`VERIFIED - NATIVE`)
- **Multi-Entity & Legislative Partitioning:** Single global database supporting 200+ country/jurisdiction HR rules partitioned by **Legislative Data Groups (LDGs)** (binding country legislation, currency, and Cost Allocation Key Flexfield structure) and **Reference Data Sets** (SetID sharing/isolation of locations, jobs, grades, and departments across Business Units).
- **Security Architecture:** Multi-layered **Role-Based Access Control (RBAC)** combining **Job Roles**, **Abstract Roles** (Employee, Line Manager, Contingent Worker), **Duty Roles**, and **Data Roles** bound to granular **HCM Security Profiles** (Person, Public Person, Organization, Position, Country, LDG, Payroll, and Document Type).

### 5. Organization Setup (`VERIFIED - NATIVE`)
- **Enterprise Hierarchy:** **Enterprise** $\rightarrow$ **Divisions** $\rightarrow$ **Legal Entities** (flagged as **Legal Employers** and **Payroll Statutory Units [PSUs]**) $\rightarrow$ **Tax Reporting Units (TRUs)** $\rightarrow$ **Business Units** $\rightarrow$ **Departments** $\rightarrow$ **Reporting Establishments** & **Locations**.
- **Jobs, Positions & Costing:** Supports Job-based, Position-based, or hybrid synchronization architectures with **Jobs**, **Job Families**, **Grades**, **Grade Rates**, **Grade Ladders**, **Positions** (FTE/headcount/overlap budgets), multi-segment **Cost Allocation Key Flexfields**, and the interactive Redwood **Directory Org Chart**.

### 6. Employee Creation (`VERIFIED - NATIVE`)
- **Hire Flow & Employment Model:** Guided Redwood **`Hire an Employee`**, **`Add a Contingent Worker`**, and **`Add a Pending Worker`** flows built on Oracle's configurable 2-tier or 3-tier **Employment Model** (*Person* $\rightarrow$ *Work Relationship* [bound to Legal Employer] $\rightarrow$ *Work Terms* $\rightarrow$ *Assignment*), with person-matching duplicate detection and pervasive date-effectiveness.
- **Bulk Load:** Enterprise mass loading via **HCM Data Loader (HDL)** hierarchical `.dat` files (`Worker.dat` merging `Worker`, `PersonLegislativeData`, `PersonName`, `WorkRelationship`, `WorkTerms`, `Assignment`), **HCM Spreadsheet Data Loader (HSDL)** Excel add-in templates, and `workers` REST API endpoints. Exact UI field counts vary by country LDG and Visual Builder Studio page personalization (`UNKNOWN / DEMO REQUIRED`).

### 7. Employee Profile (`VERIFIED - NATIVE`)
- **Person & Multi-Assignment Model:** Single global **Person Number** spanning multiple concurrent assignments, temporary assignments, or global legal-employer transfers, enriched by **Talent Profile** sections (skills, certifications, degrees, languages, career preferences).
- **Custom Fields, History & Document Records:** Extensible via **Descriptive Flexfields (DFFs)**, **Extensible Flexfields (EFFs)**, and Visual Builder Studio rules; maintains complete date-effective assignment/compensation audit history and auditable **Document Records (`Documents of Record`)** with typed metadata, issue/expiry tracking, security profiles, approval routing, and REST API access.

### 8. Recruitment (`VERIFIED - NATIVE`)
- **Oracle Recruiting Cloud (ORC):** Native unified Talent Acquisition module (`docs.oracle.com`).
- **Capabilities:** Position/Job-based **Job Requisitions**, responsive brandable **Career Sites** (with Oracle Digital Assistant candidate chatbot), **Candidate Pools** & sourcing campaigns, AI-recommended best-fit candidates, automated interview slot self-scheduling (Office 365 / Teams / Zoom) & feedback questionnaires, **Job Offer** approval workflows with e-signature, background check partner triggers, and automatic conversion to `Pending Worker` / `Employee`.

### 9. Preboarding (`VERIFIED - NATIVE`)
- **Preboarding Journeys:** Once an offer is accepted in ORC, the candidate becomes a **Pending Worker** and is automatically assigned **Preboarding Journeys** (`Allocated Checklists`) accessible via self-service prior to Day 1—covering welcome videos, document record uploads, electronic signatures, tax/compliance forms, and payment method setup.

### 10. Onboarding (`VERIFIED - NATIVE`)
- **Oracle Journeys (Enterprise Onboarding):** Multi-step, event-triggered **Journeys** (`https://docs.oracle.com/en/cloud/saas/human-resources/farws/api-journeys.html`) spanning Day 1, Week 1, 30/60/90-day check-ins, and **Probation Period** completion reviews—assigning coordinated tasks (forms, e-signatures, embedded BI reports, video tutorials, external links) across the new hire, line manager, HR specialist, IT, and Facilities, with SCIM/OIC hooks for external app and hardware provisioning.

### 11. Attendance (`VERIFIED - NATIVE`)
- **Oracle Time and Labor (OTL):** Responsive **Time Cards** and **Web Clock** (browser & mobile) (`https://docs.oracle.com/en/cloud/saas/human-resources/faitl/index.html`).
- **Geofencing, Kiosks & Locks:** Native **Geolocation & Geofencing for Web Clock** (`faqah/set-up-geolocation-and-geofencing-for-the-web-clock.html`) configurable per Worker Time Entry Profile in either **`Record and Report`** mode (captures out-of-bounds punch and alerts line manager) or **`Restrict`** mode (blocks clock-in outside site radius). Also provides the **Time Collection Device (TCD)** framework for physical biometric/badge clocks, Fast Formula / template validation & calculation rules, manager exception approvals, and payroll-transfer locks.

### 12. Leave (`VERIFIED - NATIVE`)
- **Oracle Absence Management:** Supports **Accrual** (front-loaded or incremental), **Qualification** (statutory maternity, paternity, long-term sickness banding), **No Entitlement**, **Compensatory**, and **Donation** absence plans (`faiam/index.html`).
- **Policies & Integration:** Configurable accrual matrices, waiting/vesting periods, carryover limits, ceiling caps, discretionary disbursements/cash-outs, **Calendar Events** (regional public holidays mapped by Geography Hierarchy), and real-time bidirectional sync with Time Cards and Global Payroll Absence Calculation Cards.

### 13. Shift Management (`VERIFIED - NATIVE`)
- **Oracle Workforce Scheduling:** Native workforce scheduling application (`oracle.com/a/ocom/docs/applications/hcm/workforce-scheduling.pdf`) generating schedules from workload demand, skills, labor budgets, union/statutory rest & fatigue rules, and worker preferences—supporting **open-shift broadcasting**, worker self-scheduling, and mobile shift swaps.
- **Differentials & Overtime:** Handles cross-midnight shifts, grace periods/rounding, percentage or flat-rate **Shift Differentials**, and daily/weekly/holiday overtime engines via Time and Labor Rule Templates and Global Payroll elements.

### 14. Payroll (`VERIFIED - NATIVE`)
- **Oracle Fusion Cloud Global Payroll:** First-party native gross-to-net payroll calculation engine across major countries—**explicitly including native `Payroll for India`** (`fapid/implementing-payroll-for-india.pdf`, `fapai/administering-payroll-for-india.pdf`), US, UK, Canada, Mexico, China, UAE, Saudi Arabia, Kuwait, Qatar, Bahrain, Oman, etc.—supplemented by **Global Payroll Interface (GPI)** for third-party payroll providers elsewhere.
- **Retro, Off-Cycle & F&F:** Native event-driven **Retroactive Pay** recalculation, **Expedited Payroll** (`faipb/overview-of-expedited-processing.html`) & **QuickPay** for urgent off-cycle/late-timecard payments, advance vacation pay, and complete termination Full & Final (F&F) runs.

### 15. Statutory Compliance (`VERIFIED - NATIVE`)
- **Global & Native India Payroll Localization:** Governed per Legislative Data Group via Statutory Calculation Cards, Elements, Balances, and Fast Formulas. **Oracle Fusion Cloud Payroll for India** natively delivers:
  - **Provident Fund (PF & VPF):** Employer/Employee EPF & EPS splits, administrative charges, PF Calculation Cards, and monthly remittance/enrollment reports.
  - **Employees' State Insurance (ESI):** Gross-wage threshold eligibility tracking, employee/employer contribution calculations, and ESI remittance reporting.
  - **Professional Tax (PT) & Labour Welfare Fund (LWF):** State-jurisdiction establishment mapping (Factories Act / Shops & Establishments Act) and state-specific PT/LWF deductions.
  - **Income Tax (TDS), Perquisites & Gratuity:** **Old vs New Tax Regime** calculations, Employee Self-Service Investment Declarations & Proof of Investment submissions, HRA/perquisite valuation, Gratuity/Leave Encashment exemptions, **Form 16**, and **Form 24Q** outputs.

### 16. Performance Management (`VERIFIED - NATIVE`)
- **Oracle Talent Management:** **Goal Management** (cascading organizational/shared goals & OKR target weights), **Check-Ins** & **Anytime Feedback**, configurable **Performance Documents** (competency + goal + overall ratings, multi-participant **360 evaluations**), interactive **Talent Review** 9-box calibration meetings, seamless transfer of performance ratings into **Oracle Workforce Compensation** merit/bonus worksheets, and **Performance Improvement Plan (PIP)** tracking.

### 17. Learning Management (`VERIFIED - NATIVE`)
- **Oracle Learning (Oracle Learning Cloud):** Native enterprise LMS supporting self-paced e-learning (SCORM 1.2/2004, AICC, xAPI, PDF, video), **ILT & Virtual ILT** offerings, multi-activity **Specializations**, **Learning Initiatives** (automated rule-based compliance assignments, expiration tracking, and renewal cycles), learner communities, external content connectors (LinkedIn Learning, Skillsoft), and **Oracle Dynamic Skills** integration.

### 18. Employee Self-Service (`VERIFIED - NATIVE`)
- **`Me` Redwood Portal & Mobile App:** Responsive web UX and **Oracle Fusion Cloud Applications Mobile** app + **Oracle Digital Assistant** conversational AI: workers manage personal details, contacts, tax/investment declarations, and split bank payment methods (with approval workflows), view/download digital **Payslips** & year-end tax statements (W-2 / **Form 16**), upload/request **Document Records** & BI Publisher HR letters, enroll in **Benefits**, and submit time cards, shift swaps, absences, and resignations.

### 19. Employee Exit (`VERIFIED - NATIVE`)
- **Resignation & Termination:** Employees submit self-service **Resignations** (`Me > Show More > Resignation`) or managers/HR initiate **`Terminate Work Relationship`**, computing notice periods, action reasons, and rehire recommendations.
- **Offboarding & Final Settlement:** Automatically assigns **Offboarding Journeys** (exit survey questionnaires, badge/laptop asset recovery tasks, manager handoff tasks), triggers **SCIM** / identity deactivation on the termination effective date, and feeds termination rules into **Global Payroll** for final pay, leave encashment, notice pay/recovery, and statutory gratuity.

### 20. Reports (`VERIFIED - NATIVE`)
- **OTBI, BI Publisher & HCM Extracts:** Four-tier native analytics stack:
  1. **OTBI (Oracle Transactional Business Intelligence):** Real-time drag-and-drop ad-hoc operational reporting across 100+ HCM Subject Areas respecting user Data Security Profiles.
  2. **Oracle BI Publisher:** Pixel-perfect formatted statutory forms, payslips, and employment letters.
  3. **HCM Extracts:** High-volume outbound XML/CSV/EFT payroll and benefits interfaces (`fahex/introduction-to-hcm-extracts.html`).
  4. **Oracle Fusion HCM Analytics (FAW):** Pre-built data warehouse KPIs & predictive attrition models.
- **Formats:** Scheduled bursting/email/SFTP delivery and export to **Excel, PDF, CSV, HTML, RTF, PowerPoint, and XML**.

### 21. Integrations (`VERIFIED - NATIVE`)
- **ERP, Banking & E-Signature:** Shared single data model with **Oracle Fusion Cloud ERP Financials** (zero-middleware Subledger Accounting GL posting) plus outbound GL extracts for external ERPs; native ISO 20022 / NACHA / BACS electronic payment files; native **DocuSign & Adobe Sign** tasks inside ORC and Journeys.
- **Identity, Events & APIs:** SAML 2.0 / OIDC SSO via Oracle Identity Cloud Service (OCI IAM) & third-party IdPs, **SCIM v2 REST API** for user provisioning, **Atom Feeds** for near-real-time HR lifecycle event notifications (hires, assignment changes, terminations), **Oracle Integration Cloud (OIC)** HCM adapter, and comprehensive public **REST APIs**, SOAP Web Services, and HDL.

### 22. Workflow Automation (`VERIFIED - NATIVE`)
- **HCM Approval Rules & Transaction Console:** Configurable **`If-Then` Approval Rules** (`Manage Approval Transactions for Human Capital Management` / BPM Worklist) supporting **Supervisory Hierarchy**, **Position Hierarchy**, **Department Manager**, **Role / Application Role**, **Approval Groups**, and **User-List** routing in serial, parallel, or first-responder modes—complete with auto-approval conditions, FYI notifications, reminder/expiration **Escalations**, vacation **Delegations**, and **Transaction Console** error diagnostics/reassignment.

---

## Competitor 14: BambooHR

- **Primary Domains:** `https://www.bamboohr.com`, `https://help.bamboohr.com`, `https://documentation.bamboohr.com`
- **Market Tier:** SMB & Mid-Market Cloud HRIS

### 1. Official Product Documentation (`VERIFIED - NATIVE`)
- **Public Documentation:** BambooHR maintains a publicly accessible **BambooHR Help Center** (`https://help.bamboohr.com/s/topiccatalog`), a public **Developer & REST API Portal** (`https://documentation.bamboohr.com/docs/getting-started`) with interactive endpoint schemas and webhook specifications, and public product update/platform documentation on `bamboohr.com`.

### 2. Registration Process (`VERIFIED - NATIVE`)
- **Self-Service Free Trial:** Unlike enterprise-only HCM suites, BambooHR offers an instant, self-service **7-day Free Trial** at `https://www.bamboohr.com/signup` with **no credit card required** (plus a separate *Request a Demo* flow).
- **Documented Fields:** Public signup collects standard business contact and company details (first/last name, work email, phone number, company name, employee headcount range, and country). Exact live A/B-tested field counts or client-side regex rules on authenticated onboarding screens are not hardcoded without live session inspection (`UNKNOWN / DEMO REQUIRED` for internal post-signup provisioning telemetry).

### 3. Company Onboarding (`VERIFIED - NATIVE`)
- **Sandbox & Guided Setup:** Free trials launch immediately with optional **pre-populated sample employee data** so evaluators can test custom fields, time-off requests, org charts, and onboarding packets immediately. Paid accounts are onboarded via guided implementation packages (Quickstart or dedicated Implementation Specialist) using built-in **CSV/Excel Bulk Employee Import** wizards and account settings checklists.

### 4. Tenant Configuration (`PARTIAL`)
- **Access Levels & Localization:** Single-tenant SMB architecture with granular **Access Levels** (Full Admin, Manager, Employee, and **Custom Access Levels** supporting field-by-field `View Only`, `Edit`, or `No Access` permissions across standard and custom fields) plus multi-language UI options and per-employee compensation currency selection.
- **Multi-Entity Limitations:** While companies can group staff by **Divisions**, **Locations**, and **Departments**, BambooHR lacks native multi-entity statutory tax ledgers, multi-currency financial consolidation, or country-specific statutory HR schemas comparable to Oracle LDGs or SAP CSF data models.

### 5. Organization Setup (`PARTIAL`)
- **Supported Structures:** Configurable picklist hierarchies for **Locations**, **Divisions**, **Departments**, **Employment Statuses**, **Job Titles**, and **Pay Bands** (via the Compensation Management module), rendered visually in a live, exportable **Org Chart**.
- **Enterprise Gaps:** Does **not** natively enforce enterprise **Position Management** (budgeted slot/FTE vacancy control independent of incumbents) or native multi-segment Legal Entity / GL Cost Center hierarchies (cost centers are typically modeled via custom fields or mapped inside the US Payroll GL integration).

### 6. Employee Creation (`VERIFIED - NATIVE`)
- **New Hire Wizard:** HR admins create employees via the **`Add Employee` / `New Hire`** flow (capturing personal, job, compensation, and access-level attributes while optionally triggering a **New Hire Packet** and Onboarding Checklist).
- **Effective Dating & Bulk Import:** Historical tables (Job Information, Employment Status, Compensation) store **effective-dated rows** (including future-dated changes). Mass employee creation is supported via the built-in **CSV/Excel Employee Import** tool and the REST API (`POST /v1/employees/`).

### 7. Employee Profile (`VERIFIED - NATIVE`)
- **Centralized Profile & Custom Field Builder:** Clean tabbed employee record (*Personal, Job, Time Off, Documents, Benefits, Performance, Training, Assets/Custom Tabs*). Administrators can use the **Custom Field Builder** (`bamboohr.com/resources/guides/100-ways-to-customize-bamboohr`) to add custom fields (text, dropdowns, dates, currency, checkboxes) and **custom multi-row tables** protected by field-level Access Levels, alongside structured **Employee Document** folders with shareable permissions.

### 8. Recruitment (`VERIFIED - NATIVE`)
- **Built-In ATS:** Native **Applicant Tracking System** (included in Pro tier) covering **Job Openings** with hiring-lead approval workflows, hosted brandable **Career Pages**, automated posting to major job boards (Indeed, Glassdoor, LinkedIn, ZipRecruiter) & social links, candidate talent pools, custom pipeline statuses, star ratings & collaborative team notes, interview email/calendar templates, and **Offer Letter** templates with native **E-Signature** that convert accepted candidates directly into active employee records.

### 9. Preboarding (`VERIFIED - NATIVE`)
- **New Hire Packets:** Triggered automatically prior to the employee's start date, sending a customizable welcome email ("Get to Know You" intro, first-day location/time, key team members) and secure pre-day-1 self-service access to fill personal fields and electronically sign onboarding forms, handbooks, and tax/direct-deposit paperwork.

### 10. Onboarding (`VERIFIED - NATIVE`)
- **Automated Onboarding Checklists:** Role-, department-, or location-filtered **Onboarding Task Templates** (`https://www.bamboohr.com/platform/onboarding`) with relative due dates (e.g., 5 days before start, Day 1, Day 30/90 probation check-in), multi-owner assignments (HR, IT, Manager, Buddy), native e-signature document packets, and a centralized completion dashboard.
- **IT & Asset Caveat:** Tracks company assets on an **Assets** tab and assigns manual IT setup tasks, but lacks native first-party SaaS app provisioning or laptop MDM (relying on SAML/IdP or Marketplace connectors).

### 11. Attendance (`VERIFIED - NATIVE`)
- **BambooHR Time Tracking (Add-On):** Supports desktop web clock-in/out, **BambooHR Mobile App** clock-in/out (with optional geolocation/geofencing enforcement), iPad/browser **Time Kiosk** PIN punching, manual hour entry, project/task time allocation, paid/unpaid break rules, automated **US 50-state daily/weekly overtime** calculation, and manager timesheet approval & lock flowing straight into BambooHR US Payroll (`https://www.bamboohr.com/platform/time-and-attendance/time-tracking`). Hardware biometric terminals require Marketplace partner integrations.

### 12. Leave (`VERIFIED - NATIVE`)
- **Time Off Management:** Unlimited custom **Time Off Categories** (Vacation/PTO, Sick, Bereavement, Parental, Jury Duty, Comp Time), flexible **Accrual Policies** (per pay period, monthly, annual, or hours-worked accruals; tenure milestones; waiting periods; **carryover caps**; balance ceilings), future balance calculator, multi-step approval workflows, and the **"Who's Out" Calendar** with company holidays.

### 13. Shift Management (`PARTIAL`)
- **Native Basic Shift Scheduling:** BambooHR added native **Shift Scheduling** inside Time & Attendance (`https://www.bamboohr.com/product-updates/introducing-shift-scheduling-in-time-attendance`), enabling managers to create/publish one-time or recurring calendar shifts, detect PTO/overlap conflicts, enforce scheduled clock-in windows, and display upcoming shifts to employees on web and mobile.
- **Enterprise Scheduling Limitations:** Lacks native complex **shift differential** pay engines, intricate cross-midnight industrial rules, shift-bidding marketplaces, or AI labor-demand forecasting—for which BambooHR officially offers two-way **Marketplace Integrations** with **Deputy** (`bamboohr.com/integrations/listings/deputy`), **7shifts**, and **When I Work**.

### 14. Payroll (`PARTIAL`)
- **US-Only Native Payroll:** **BambooHR Payroll** (`https://www.bamboohr.com/platform/payroll`) is an integrated first-party payroll add-on **strictly for US-based employees** (all 50 US states), supporting automated time/PTO/benefits sync, direct deposit, federal/state/local tax filing, global overrides (`bamboohr.com/product-updates/payroll-global-overrides`), **unlimited regular and off-cycle payroll runs** (bonuses, commissions, retro adjustments), and termination final payouts.
- **Global & India Payroll:** BambooHR has **no native international or India payroll engine**. Non-US workers are paid via **BambooHR Global Employment (powered by Remote EOR)** (`https://www.bamboohr.com/platform/global-employment/eor`) or third-party global payroll integrations.

### 15. Statutory Compliance (`PARTIAL`)
- **United States Only (Native):** Native automated tax filings (Form W-2, 1099 contractors, 940/941, state unemployment/withholding), ACA reporting, EEO-1 / VETS-4212 reports, and I-9 / E-Verify workflows for US employers.
- **India Statutory Compliance:** **Not natively supported**—BambooHR does not compute Indian EPF, ESI, Professional Tax, LWF, Gratuity, or TDS / Form 16 natively; Indian compliance requires **Remote EOR** (`VERIFIED - ADDON/INTEGRATION`) or an external Indian payroll system.

### 16. Performance Management (`VERIFIED - NATIVE`)
- **Performance & Compensation Modules:** Supports individual & shared **Goals** (progress % and milestones), automated **Performance Review** cycles (self, manager, and peer/360 feedback prompts), ongoing **1:1 Assessment / Feedback** notes, a core **Performance Matrix** (4-box assessment grid), and **Compensation Management** (pay bands, benchmark data, and merit-cycle approval workflows). Does not provide complex enterprise 9-box succession calibration boards or a dedicated standalone PIP automation engine beyond custom review/document workflows.

### 17. Learning Management (`VERIFIED - ADDON/INTEGRATION`)
- **Training Tracking Only (No Native LMS):** Includes a native **Training** tab to assign, track, and report on required trainings, completion dates, costs, credits, and recurring certification expirations, **but does not host or play SCORM/video e-learning courses natively**. Full LMS course delivery relies on **BambooHR Marketplace** partners (e.g., TalentLMS, Litmos, Absorb LMS, Docebo).

### 18. Employee Self-Service (`VERIFIED - NATIVE`)
- **Web & Mobile App ESS:** Employees use the BambooHR web portal and native **BambooHR Mobile App** (iOS/Android) to browse the company directory & Org Chart, submit personal/contact/address edits (routed through approval workflows), clock in/out, request Time Off, view US **Paystubs & W-2s**, complete **US Benefits Open Enrollment**, respond to eNPS **Employee Wellbeing/Satisfaction** surveys, and sign HR letters/forms via built-in **E-Signatures**.

### 19. Employee Exit (`VERIFIED - NATIVE`)
- **Termination & Offboarding:** The **`Terminate Employee`** action records effective termination date, voluntary/involuntary type, reason, and **Eligible for Rehire** status, revoking login access on the scheduled date and automatically launching customizable **Offboarding Checklists** (`https://help.bamboohr.com/s/article/1467415`) for company asset recovery, exit interview tasks, manual/IdP IT account revocation tasks, document archiving, and US final paycheck processing.

### 20. Reports (`VERIFIED - NATIVE`)
- **Standard & Custom Report Builder:** Ships with dozens of pre-built operational reports (Headcount, Turnover, Additions & Terminations, Birthdays/Anniversaries, Time Off Balances, EEO, Payroll Journal/Summary, Audit Trail) plus a drag-and-drop **Custom Report Builder** supporting custom fields, point-in-time historical filtering, formula/summary totals, scheduled automated email sharing, and **Excel, PDF, CSV, and REST API** outputs.

### 21. Integrations (`VERIFIED - NATIVE`)
- **Marketplace, GL & Identity:** **150+ pre-built Marketplace integrations** (`https://help.bamboohr.com/s/article/1944066`), native **QuickBooks Online & NetSuite General Ledger** payroll journal integrations (`bamboohr.com/product-updates/netsuite-accounting-integration`), US ACH direct deposit, built-in native **E-Signatures**, SAML 2.0 **SSO** (Okta, Microsoft Entra ID, Google Workspace, OneLogin; SCIM user provisioning handled via IdP connectors/API), and **SHA-256 HMAC-signed Webhooks** (`documentation.bamboohr.com/docs/webhooks`—both UI Global Webhooks and API Permissioned/Event-Based Webhooks).
- **Public API:** Well-documented **BambooHR REST API** (`https://api.bamboohr.com/api/gateway.php/{companyDomain}/v1`, JSON/XML) supporting HTTP Basic API Key and OAuth 2.0 authentication.

### 22. Workflow Automation (`PARTIAL`)
- **Approval Workflows:** Configurable multi-step sequential **Approval Workflows** for Job Information updates, Compensation changes, Promotion/Transfer requests, Employment Status changes, Time Off requests, Asset/Training requests, and Custom Tab changes—supporting conditional routing by **Department, Division, or Location**.
- **Scope Limitation:** Unlike Rippling Workflow Studio or Workday BPF, BambooHR does not offer an arbitrary low-code cross-application `If-This-Then-That` automation studio capable of firing custom external SaaS actions or arbitrary webhook/Slack workflows from any calculated attribute expression.

---

## Competitor 15: Rippling

- **Primary Domains:** `https://www.rippling.com`, `https://help.rippling.com`, `https://developer.rippling.com`
- **Market Tier:** Unified Global HR, IT & Finance Platform (SMB to Enterprise)

### 1. Official Product Documentation (`VERIFIED - NATIVE`)
- **Public Documentation:** Rippling publishes a completely public **Rippling Developer Platform** (`https://developer.rippling.com/documentation/rest-api`) covering REST API endpoints, Supergroups, Webhooks, Leave/Time guides, and App Studio, alongside a public **Rippling Help Center** (`https://help.rippling.com/`) and country-by-country hiring/statutory guides (`https://www.rippling.com/en-IN`, `https://www.rippling.com/country-hiring/india-employees`). Some granular admin walkthroughs link directly into authenticated in-app setup flows.

### 2. Registration Process (`UNKNOWN / DEMO REQUIRED`)
- **Sales-Assisted Quote & Demo Flow:** Rippling uses a modular, custom-quoted sales model (`See Rippling` / Request Demo form on `rippling.com` capturing work email, name, company size, and headquarters country) rather than an unassisted public free-trial sandbox.
- **Gated Items:** Authenticated self-onboarding / entity-KYC verification screens, post-contract account provisioning steps, and exact input field counts behind the Rippling signup wall are not publicly inspectable (`UNKNOWN / DEMO REQUIRED`).

### 3. Company Onboarding (`VERIFIED - NATIVE`)
- **Guided Multi-Entity Onboarding:** Once provisioned, company admins complete guided digital onboarding modules configuring Legal Entities, tax agency authorizations, corporate bank accounts, work locations, **Supergroups**, leave/attendance policies, and **CSV Bulk-Hire / Historical Payroll Imports** with dedicated Rippling implementation specialists. Authenticated KYC/tax-authorization screen field counts are `UNKNOWN / DEMO REQUIRED`.

### 4. Tenant Configuration (`VERIFIED - NATIVE`)
- **Unified Employee Graph & Multi-Entity:** Built on Rippling's single **Employee Graph**, natively supporting multiple domestic and international **Legal Entities**, 185+ countries, local currencies, and localized employment/tax compliance inside one workspace.
- **Supergroups & Permissions:** Access control and policy targeting are driven by **Supergroups** (`developer.rippling.com/documentation/rippling-platform/supergroups/getting-started`)—dynamic boolean/attribute expressions (e.g., `Country == India AND Department == Engineering AND Level >= L4`) that automatically update group membership, **Permission Profiles**, IT security policies, and spend limits in real time whenever employee attributes change.

### 5. Organization Setup (`VERIFIED - NATIVE`)
- **Structures & Headcount Planning:** Models multiple **Legal Entities / Subsidiaries**, **Work Locations**, **Departments**, **Teams**, **Job Families**, **Levels / Compensation Bands**, custom accounting **Dimensions / Cost Centers / Job Codes**, **Headcount Planning** (position-style approved headcount slots tied to Finance budgets and Recruiting requisitions), and a live interactive **Org Chart**.

### 6. Employee Creation (`VERIFIED - NATIVE`)
- **Unified 90-Second Hire Flow:** Admins initiate a single **`Hire`** workflow selecting worker type (`Full-Time/Part-Time Employee`, `Contractor`, or `EOR Employee`), country/legal entity, role, manager, location, compensation, and start date—which automatically generates a localized employment agreement/offer letter, triggers preboarding tax/bank collection, and queues SaaS app & laptop provisioning.
- **Effective Dating & Bulk Load:** Supports effective-dated job/compensation transitions on the Employee Graph, two-pass **CSV Bulk-Hire and Custom-Field Bulk-Update** imports, and programmatic worker management via the Rippling REST API.

### 7. Employee Profile (`VERIFIED - NATIVE`)
- **Cross-Domain Worker Record:** Unlike HR-only profiles, each Rippling **Worker Profile** unifies HR demographics, job/compensation history, payroll/tax filings, leave balances, timesheets, **assigned corporate laptops/MDM status**, **provisioned third-party SaaS accounts**, and corporate cards/expenses.
- **Extensibility & Documents:** Extensible via **Custom Fields** (`GET /custom-fields/`) and relational **Custom Objects** (`Catalog`), complete with effective-dated employment timelines and encrypted **Documents** repositories.

### 8. Recruitment (`VERIFIED - NATIVE`)
- **Rippling Recruiting:** Native ATS built directly on the Employee Graph (`rippling.com/blog/introducing-rippling-recruiting`).
- **Capabilities:** Headcount- and compensation-band-enforced **Job Requisitions**, branded **Career Sites** & job board syndication, sourcing & talent pools, automated interview self-scheduling & structured scorecards, multi-stakeholder offer approvals, and native e-sign **Offer Letters** that seamlessly trigger HR, Payroll, and IT onboarding upon signature.

### 9. Preboarding (`VERIFIED - NATIVE`)
- **Day-0 Self-Onboarding Portal:** Immediately after signing the offer/contract via Rippling's native e-signature engine, pre-hires log in before Day 1 to enter personal/emergency contact details, national IDs & localized tax withholding declarations (e.g., PAN/Aadhaar/PF/tax regime in India; W-4/I-9 in US), bank payout accounts, background check authorizations, and policy handbook acknowledgments.

### 10. Onboarding (`VERIFIED - NATIVE`)
- **Unified HR + IT + Finance Onboarding:** Beyond standard HR checklists and probation milestone reminders, Rippling natively executes **IT App Provisioning** (creating Google Workspace / Microsoft 365 emails, Slack channels, GitHub repos, and Zoom accounts automatically via Supergroups) and **Rippling Device Management (MDM)** (`rippling.com/products/it/device-management`—ordering, zero-touch pre-configuring with disk encryption/agents, shipping, and inventory-tagging Mac/Windows laptops to the employee's profile).

### 11. Attendance (`VERIFIED - NATIVE`)
- **Rippling Time & Attendance:** Native time-tracking engine (`https://www.rippling.com/products/hr/time-and-attendance`) supporting desktop web punches, **Rippling Mobile App** clock-in/out with **GPS Geofencing**, and the **Rippling Timeclock Kiosk** app on iPads/tablets (featuring PIN entry, **selfie photo verification**, and QR/badge scanning to prevent buddy punching).
- **Compliance & Lock:** Automatically flags missed clock-outs, duplicate punches, meal/rest-break violations, and unauthorized overtime; routes exceptions for manager approval, enforces pay-period locks, and flows approved hours into Payroll with zero CSV sync.

### 12. Leave (`VERIFIED - NATIVE`)
- **Rippling Leave Management:** Configurable global and statutory leave policies (PTO, Casual Leave, Earned/Privilege Leave, Sick Leave, Statutory Maternity/Paternity Leave) with real-time accrual ledgers, carryover caps, tenure tiers, regional public holiday calendars, programmatic **Leave Program Evaluations** (`https://developer.rippling.com/documentation/rest-api/guides/leave`—`/leave-types/`, `/leave-balances/`, `/leave-accruals/`, `/leave-requests/`), and automatic sync with Shift Scheduling and prorated Global Payroll.

### 13. Shift Management (`VERIFIED - NATIVE`)
- **Rippling Scheduling:** Native workforce scheduling module (`https://www.rippling.com/products/hr/scheduling`) featuring demand- and labor-budget-aware shift building, real-time wage cost calculations, open shifts, mobile shift trades/swaps, schedule-enforced clock-in restrictions, cross-midnight shift handling, configurable **shift differentials**, and location-based daily/weekly overtime rules.

### 14. Payroll (`VERIFIED - NATIVE`)
- **Rippling Global Payroll & EOR:** Native global payroll engine allowing organizations to run domestic and international payroll across **50+ native/localized Global Payroll countries (explicitly including India, US, UK, Canada, Australia, UAE, Singapore, Ireland, etc.)** plus **Employer of Record (EOR)** and Contractor payments across **185+ countries** (`https://www.rippling.com/en-IN`) in local currencies from a single platform.
- **Retro, Off-Cycle & F&F:** Supports automated pro-rata & retroactive/arrears adjustments, unlimited on-demand **off-cycle pay runs** (bonuses, equity exercises, corrections, reimbursements), and automated **Full & Final (F&F)** termination settlements.

### 15. Statutory Compliance (`VERIFIED - NATIVE`)
- **Global & India Native Statutory Coverage:** Automates statutory calculations, deductions, challans/filings, and employee tax forms across supported Global Payroll and EOR jurisdictions. For **India** (`https://www.rippling.com/country-hiring/india-employees` — supported via both **Rippling Global Payroll for local Indian entities** and **Rippling EOR**), Rippling covers:
  - **Employees' Provident Fund (EPF):** Automated 12% employee / 12% employer contribution calculations and monthly **ECR** file generation for EPFO.
  - **Employees' State Insurance (ESI):** Gross-wage threshold (`₹21,000/month`) tracking, 0.75% employee / 3.25% employer deductions, and monthly ESIC challans.
  - **Professional Tax (PT):** Automated state-wise PT slab deductions by employee work state (e.g., Karnataka, Maharashtra, Tamil Nadu, Telangana).
  - **Tax Deducted at Source (TDS):** Monthly salary income-tax slab withholding, employee tax declarations, statutory deposit compliance, and **Form 16** issuance, plus statutory leave & gratuity calculations on exit.

### 16. Performance Management (`VERIFIED - NATIVE`)
- **Rippling Performance Management:** Native module (`https://www.rippling.com/products/hr/performance-management`) supporting cascading **Goals / OKRs**, automated review cycles (**360-degree, peer, upward, self, and manager reviews**), structured **1:1 meeting workspaces**, interactive **9-box calibration grids**, integrated **Compensation Bands & Merit/Bonus calibration cycles** (writing approved raises directly into Global Payroll), and PIP documentation workflows.

### 17. Learning Management (`VERIFIED - NATIVE`)
- **Rippling Learning Management (LMS):** First-party LMS (`rippling.com/blog/introducing-rippling-learning-management`) offering both a pre-built compliance catalog (anti-harassment, data security, workplace safety) and custom course authoring (**SCORM**, video, PDF, quizzes), with automated **Supergroup-based enrollment** (e.g., auto-enrolling new hires by state/country or managers upon promotion), automated overdue escalations, and completion certificates.

### 18. Employee Self-Service (`VERIFIED - NATIVE`)
- **Web & Mobile App ESS:** Employees use the Rippling web dashboard (with unified **SSO App Launcher**) and **Rippling Mobile App** (iOS/Android) to view/download localized **Payslips** and year-end tax forms (W-2, P60, **Form 16**), sign HR letters & agreements via native e-signature, enroll in **Benefits**, submit expense claims, clock in/out, swap shifts, request leave, and update personal/bank/tax details with configurable approval routing.

### 19. Employee Exit (`VERIFIED - NATIVE`)
- **Unified HR + IT + Finance Offboarding:** One-click termination workflow specifying separation date, voluntary/involuntary reason, and rehire status that simultaneously:
  1. Computes **Final Pay / Full & Final settlement** (prorated salary, accrued leave encashment, severance/gratuity).
  2. **Instantly revokes SSO & deprovisions 600+ connected SaaS apps via SCIM** (with optional email forwarding/archiving).
  3. **Remotely locks/wipes company laptops** via Rippling MDM and dispatches prepaid hardware return boxes & storage tracking.
  4. Sends **Exit Surveys** and generates relieving/experience/termination letters via native document templates.

### 20. Reports (`VERIFIED - NATIVE`)
- **Rippling Custom Reports & Analytics:** Real-time BI and reporting engine (`rippling.com/blog/ripplings-real-time-reporting-engine`) querying unified data across HR, Global Payroll, Time, Recruiting, LMS, IT Devices/Apps, and Spend—supporting **SQL-like formula/calculated columns**, cross-object joins, **pivot tables**, point-in-time historical comparisons, visual charts, role-scoped sharing, scheduled automated delivery, and **CSV, Excel, and PDF** exports.

### 21. Integrations (`VERIFIED - NATIVE`)
- **App Shop, ERP/GL, Identity & Native E-Sign:** **600+ pre-built App Shop integrations**, certified **Oracle NetSuite (SuiteApp), QuickBooks Online/Desktop, Xero, and Sage Intacct** General Ledger journal integrations, domestic & international direct-deposit payment rails, **native built-in E-Signature** engine, and first-party **Rippling Identity Provider (SAML 2.0 / OIDC SSO & Inbound/Outbound SCIM)** (plus external IdP integration with Okta/Entra ID).
- **Webhooks & Developer APIs:** Real-time JSON **Webhooks** for Custom Object `Created/Updated/Deleted` events (`developer.rippling.com/documentation/rippling-platform/developer/webhooks/gettingstarted`), date-versioned **Rippling REST API** (`https://rest.ripplingapis.com/`, Bearer/OAuth 2.0, cursor pagination, `$expand`/`filter`), and **Rippling App Studio** custom internal apps.

### 22. Workflow Automation (`VERIFIED - NATIVE`)
- **Rippling Workflow Studio & Recipes:** Cross-platform low-code/no-code automation engine (`rippling.com/blog/go-beyond-basic-automation-with-workflow-automator`) plus pre-built **Recipes**. Any event, schedule, or field threshold across the Employee Graph, Timeclock, Payroll, MDM device health, or connected third-party apps can trigger multi-step **`If/Else` conditional workflows**, **Supergroup-resolved multi-tier Approvals**, **Escalations**, task creation, Slack/Teams/Email alerts, or outbound webhook/API calls.

---

---

## Competitor 16: HiBob (Bob)

**Positioning:** Modern mid-market multinational HCM/HRIS (typically 50–2,500+ employees) combining core HR, culture/engagement tools, talent & compensation management, UK/US native payroll, and global Payroll Hub orchestration.

### 1. Official Product Documentation
- **Rating:** `VERIFIED - NATIVE`
- **Domains Verified:**
  - Marketing & Product Specifications: `https://www.hibob.com/`
  - Public Knowledge Base / Help Center: `https://help.hibob.com/hc/en-us` (publicly browsable Zendesk articles covering Core HR, Permissions, Time Off, Attendance, Payroll Hub, UK/US Payroll, Talent, Compensation, Learning, and Your Voice).
  - Public Developer & API Reference: `https://apidocs.hibob.com/` (public OpenAPI/ReadMe documentation covering REST endpoints, OAuth 2.0 / Service Users, Rate Limits, Webhooks v2, and machine-readable `.md` / `llms.txt` routes).
- **Gated Scope:** Customer-specific support tickets, sandbox credentials, and internal implementation project workspaces require authenticated Bob tenant access.

### 2. Registration Process
- **Rating:** `PARTIAL`
- **Model:** Sales-led enterprise/mid-market intake (`https://www.hibob.com/landing/request-demo/`). HiBob does **not** offer a public self-serve signup or instant free trial workspace.
- **Documented Public Intake Fields:** First Name, Last Name, Work Email, Company Name, Employee Headcount bracket, Country/Region, and Phone Number.
- **Gated Items:** Post-contract tenant provisioning screens, admin bootstrap invitation flows, and exact internal validation rules are `UNKNOWN / DEMO REQUIRED`.

### 3. Company Onboarding
- **Rating:** `PARTIAL`
- **Capabilities Verified:** HiBob provides consultant-assisted implementation backed by structured CSV/XLSX bulk import templates for core employee directories and historical tables (work history, salary history), site and public holiday calendar setup, permission group configuration, and Payroll Hub mapping.
- **Gated Items:** Exact step-by-step screens of internal implementation wizards or consultant provisioning tooling are `UNKNOWN / DEMO REQUIRED`.

### 4. Tenant Configuration
- **Rating:** `VERIFIED - NATIVE`
- **Multi-Entity / Multi-Site Architecture:** Operates a unified global single-tenant workspace organized primarily around **Sites** (geographic offices or remote country hubs) and custom legal-entity fields/lists, allowing localized currencies, time zones, holiday calendars, and time-off policies per site while preserving global directory visibility.
- **Permissions Architecture (`Settings > Account > Permission Groups`):** Uses a dual-axis RBAC model separating **People Scope** (*whose* records a group can access, filtered dynamically by site, department, lifecycle status, or reporting line) from **Data Scope** (*which* profile categories, individual fields, or historical multi-row table logs the group can view, edit, or approve).

### 5. Organization Setup
- **Rating:** `VERIFIED - NATIVE`
- **Structural Elements:** Sites/branches, Departments, Teams/Sub-teams, Job Catalog (job families, titles, job levels/grades), Cost Centers, and Position Management (via **Bob Workforce Planning** for budgeted open/filled positions).
- **Org Chart:** Live, dynamically generated interactive **Org Chart** built from `Reports to` manager relationships with site/department filtering and export options.

### 6. Employee Creation
- **Rating:** `VERIFIED - NATIVE`
- **Creation Methods:**
  - **Hire Wizard:** Template-driven New Hire wizard pre-populating site-specific fields, work patterns, time-off policies, payroll fields, and onboarding flows.
  - **ATS Inbound Push:** Automated new-hire creation via the public `/v1/employees` / Hire API from Bob Hiring or external ATS platforms (Greenhouse, Ashby, Lever, Workable).
  - **Bulk Import:** XLSX/CSV bulk import with validation error sorting for initial migration and mass updates.
  - **Worker Types:** Supports direct full-time/part-time employees, interns, and independent contractors tracked in HRIS; HiBob is **not** an Employer of Record (EOR) entity and integrates with EOR partners (e.g., Deel, Remote, Papaya Global) for EOR hiring.

### 7. Employee Profile
- **Rating:** `VERIFIED - NATIVE`
- **Data Architecture:** Organized into customizable **Categories** (e.g., *Basic Info, Work, Personal, Financial, Payroll, Lifecycle, EEO*) containing both single-value fields and multi-row effective-dated **Employee Tables** (*Work History, Employment Contract, Salary/Variable Pay History, Equity, Training*).
- **Effective-Dated History & Documents:** Future-dated promotions or pay changes automatically become active on their effective date; table-level `View history` permissions govern historical audit visibility. Includes personal, confidential, and shared **Docs** folders with e-signature support.

### 8. Recruitment
- **Rating:** `VERIFIED - ADDON/INTEGRATION`
- **Capabilities Verified:** Offers **Bob Hiring**, a native add-on Applicant Tracking System (`https://www.hibob.com/product/hiring-ats`) linked to Workforce Planning positions, branded career pages, job board distribution, customizable pipelines, interview scorecards, and seamless convert-to-hire. Also maintains first-class REST Hire API (`https://apidocs.hibob.com/reference/hire`) connectors for organizations using external enterprise ATS platforms.

### 9. Preboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Automated pre-start **Flows** triggered prior to an incoming hire's start date, providing restricted pre-boarding portal access to introduce team members/clubs, collect bank/tax/personal details, complete e-signature contract and policy sign-offs, and trigger IT preparation tasks.

### 10. Onboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Condition-driven Onboarding **Task Lists** and **Flows** tailored by site, department, or role; multi-stakeholder task assignment (new joiner, manager, HR, IT, buddy); 30-60-90 day check-in milestones; and probationary period tracking via employment contract tables and automated reminder triggers.

### 11. Attendance
- **Rating:** `PARTIAL`
- **Capabilities Verified:** Native **Time and Attendance** (`https://www.hibob.com/features/time-attendance/`) supports web clock-in/out, iOS/Android mobile app clock-in/out, Slack and Microsoft Teams punch commands, manual/duration timesheet entry, missed-punch edits with audit notes, and manager timesheet approval cycles, plus `/v1/attendance` import APIs.
- **Limitations:** HiBob does **not** manufacture first-party biometric timeclock hardware and does **not** document native GPS geofencing enforcement inside core Bob mobile clock-in; organizations requiring physical biometric clocks or strict radius geofencing integrate third-party WFM/clock vendors into Bob's Attendance API.

### 12. Leave
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **Time Off** module (`https://www.hibob.com/features/time-off/`) supporting paid/unpaid leave policies, daily/hourly tracking, configurable accrual frequencies (monthly, annual, per-pay-cycle, tenure-tiered), carry-over caps and expiry dates, negative balance thresholds, TOIL/comp-time banking, and site-based regional public holiday calendars with per-employee overrides.

### 13. Shift Management
- **Rating:** `VERIFIED - ADDON/INTEGRATION`
- **Capabilities Verified:** Core Bob configures standard working patterns (days/hours per week) and overtime classification rules on timesheets, but complex roster/rota shift scheduling, cross-midnight shift optimization, shift bidding, and real-time fatigue compliance are delegated to HiBob Marketplace WFM partners (such as Deputy, Quinyx, or Planday).

### 14. Payroll
- **Rating:** `PARTIAL`
- **Native Payroll Engines:**
  - **UK Payroll (`https://www.hibob.com/features/uk-payroll/`):** Native HMRC-recognized gross-to-net UK payroll engine handling PAYE, National Insurance, pensions, statutory leave pay, RTI submissions, and P60/P45/payslip distribution inside Bob.
  - **US Payroll (`https://www.hibob.com/features/us-payroll/`):** Native multi-state US gross-to-net payroll engine automating federal/state/local tax withholding, W-2/1099 filings, benefits deductions, and direct deposits.
- **Rest of World & India:** Managed via **Bob Payroll Hub** (`https://www.hibob.com/features/payroll-hub/`) and Payroll Connect, which aggregate real-time HR, salary, variable pay, and time-off deltas per pay cycle for sync/export to local or multi-country payroll providers. No native India gross-to-net calculation engine.

### 15. Statutory Compliance
- **Rating:** `PARTIAL`
- **Capabilities Verified:** Direct payroll tax & statutory compliance in the UK (HMRC RTI) and US (federal/state tax filings), global GDPR/ISO-certified data privacy controls, EEO/DEI reporting, and EU Whistleblowing Directive compliance via *Your Voice*.
- **India Localization:** Supports Indian sites, INR compensation records, Indian public holiday calendars, and custom Indian ID/tax fields in employee profiles, while Indian statutory payroll deductions/filings (PF, ESI, PT, TDS) require an external local payroll provider connected via Payroll Hub.

### 16. Performance Management
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **Performance** (`https://www.hibob.com/features/performance/`) and **Compensation** (`https://www.hibob.com/features/compensation/`) suites supporting company/department/individual goals (OKRs), structured 1-on-1 check-in templates, 360-degree review cycles (self, manager, peer, upward), 9-box talent & potential calibration grids, and multi-currency merit/bonus/equity compensation review worksheets with budget guardrails and pay equity gap analytics.

### 17. Learning Management
- **Rating:** `VERIFIED - ADDON/INTEGRATION`
- **Capabilities Verified:** Offers **Bob Learning** (`https://www.hibob.com/features/learning/`), a native add-on LMS integrated into Bob featuring AI-assisted course authoring, SCORM support, automated onboarding/compliance learning paths by role or site, content partner libraries, and completion tracking in employee profiles, alongside Marketplace connectors to 360Learning, Docebo, and WorkRamp.

### 18. Employee Self-Service
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Web portal and native iOS/Android Bob Mobile App providing directory/org chart lookup, personal data updates, payslip downloads, time-off requests, attendance clock-in, letter/document e-signatures, pulse **Surveys**, social homepage **Shoutouts & Kudos**, affinity **Clubs**, and **Your Voice** (`https://www.hibob.com/features/your-voice/`)—an encrypted anonymous whistleblowing and misconduct reporting portal open to employees and external stakeholders with case ID tracking and two-way anonymous messaging.

### 19. Employee Exit
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Termination wizard capturing effective termination date, reason/type (voluntary/involuntary), and notice details; automated **Offboarding Flows & Task Lists** for IT account revocation, physical asset/laptop return, manager knowledge handover, exit surveys, and automatic notification/pro-rata sync to Payroll Hub or UK/US Payroll.

### 20. Reports
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Out-of-the-box report templates, custom multi-category/table report builder, **People Analytics** (`https://www.hibob.com/features/people-analytics/`) executive KPI boards (headcount, attrition, DEI, absenteeism, compensation), scheduled email/SFTP report delivery, CSV/XLSX/PDF exports, and `/v1/company/reports` REST API extraction.

### 21. Integrations
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** 100+ pre-built Marketplace integrations covering ERP/accounting (NetSuite, Xero, QuickBooks, Sage Intacct), payroll (ADP, Paylocity, Papaya Global, Deel, Payfit), e-signature (DocuSign, Dropbox Sign), SSO & SCIM provisioning (Okta, Microsoft Entra ID, Google Workspace, OneLogin), collaboration (Slack, Microsoft Teams), public REST API (`https://apidocs.hibob.com/`), and **Webhooks v2** event subscriptions.

### 22. Workflow Automation
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Event-driven **Workflows & Flows** (`https://www.hibob.com/features/workflows/`) triggered by lifecycle milestones (hire, probation end, work anniversary, termination), profile/table changes, or scheduled date offsets, supporting conditional filters, multi-step sequential/parallel approval chains, automated task generation, Slack/email reminders, and outbound webhook calls.

---

## Competitor 17: Personio

**Positioning:** Leading European SMB & mid-market HRIS and People Operations platform (typically 10–2,000 employees) built around core HR, recruiting, time & shift management, German native payroll/DATEV integration, European preliminary payroll, and EU compliance.

### 1. Official Product Documentation
- **Rating:** `VERIFIED - NATIVE`
- **Domains Verified:**
  - Marketing & Product Pages: `https://www.personio.com/`
  - Public Help Center & Voyager Knowledge Base: `https://support.personio.de/hc/en-us` (and localized equivalents; publicly readable step-by-step configuration articles for legal entities, profiles, imports, time tracking, absences, workflows, and reports).
  - Public Integration Marketplace: `https://www.personio.com/marketplace/` (`https://marketplace.personio.com/`)
  - Public Developer Hub: `https://developer.personio.de/` (public OpenAPI/ReadMe documentation for Auth, Personnel v1/v2, Attendances, Absences, Recruiting API, Custom Reports API, and Webhooks v2).

### 2. Registration Process
- **Rating:** `VERIFIED - NATIVE`
- **Model:** Dual motion—offers a **self-serve 14-day Free Trial** (`https://www.personio.com/free-trial/`) requiring no credit card and expiring automatically, pre-populated with demo employees (with option to upload real data under GDPR), alongside sales-assisted live demos.
- **Documented Public Form Fields:** Work Email Address, First Name, Last Name, Company Name, Employee Headcount range, Country, and Phone Number.
- **Gated Items:** Commercial contract conversion and paid production tier (`Core` vs `Core Pro`) provisioning internals are `UNKNOWN / DEMO REQUIRED`.

### 3. Company Onboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Interactive in-app setup tours inside trial/new tenants combined with structured XLSX/CSV import wizards (`support.personio.de` — *Overview of data imports*) covering employee master data, historical salaries, attendances, absences, and documents, plus dedicated customer implementation onboarding plans for production launches.

### 4. Tenant Configuration
- **Rating:** `VERIFIED - NATIVE`
- **Multi-Entity Architecture:** Supports **Legal Entities (Subcompanies)** under *Settings > Organization > Legal Entities* (note: documented on `support.personio.de` as a permanent structural enablement once activated) alongside physical **Workplaces (Offices)**, allowing entity-specific payroll worksheets, career pages, document templates, and attributes.
- **Permissions Architecture:** Granular attribute-level and app-level RBAC (*Settings > People > Employee Roles*) supporting `View`, `Propose` (requires approval), and `Edit` rights scoped dynamically to *Own data*, *Direct reports*, or custom filter expressions (e.g., specific legal entity, workplace, or department).

### 5. Organization Setup
- **Rating:** `VERIFIED - NATIVE`
- **Structural Elements:** Legal Entities/Subcompanies, Workplaces/Offices, hierarchical Departments, Teams (sub-departmental units), Job Architecture/Roles & Levels catalog, and Cost Centers (supporting percentage split allocations across multiple cost centers per employee).
- **Org Chart:** Dynamic real-time **Org Chart** arrangeable by **People** (supervisor hierarchy), **Departments**, or **Teams** (cannot be manually dragged out of sync with profile attributes), with filters by Legal Entity and Workplace and export support.

### 6. Employee Creation
- **Rating:** `VERIFIED - NATIVE`
- **Creation Methods:** Single-employee creation dialog, seamless one-click candidate-to-employee creation from Personio Recruiting, XLSX/CSV bulk import, and programmatic `POST` via Personio Employees API.
- **Worker Types:** Designed for direct internal employees (full-time, part-time, working students, mini-jobbers, fixed-term) and tracked external/freelance records; Personio does **not** operate as an Employer of Record (EOR) service.

### 7. Employee Profile
- **Rating:** `VERIFIED - NATIVE`
- **Data Architecture:** Structured into customizable sections (*Public Profile, Personal Info, HR Information*, plus Attendance, Absence, Salary, Documents, Onboarding, Notes, and History tabs).
- **Effective-Dated History & Documents:** Supports scheduled future-dated attribute changes and effective-dated base/variable salary timelines with full audit history. Includes categorized document folders, mail-merge document generation from `.docx` placeholders, and built-in eIDAS-compliant e-signatures.

### 8. Recruitment
- **Rating:** `VERIFIED - ADDON/INTEGRATION`
- **Capabilities Verified:** Native **Personio Recruiting** app add-on (`https://www.personio.com/product/recruiting/`) providing legal-entity-specific career sites, multiposting across 1,000+ job boards, customizable pipeline stages, CV parsing, automated interview scheduling with Google/Microsoft calendar sync, structured evaluation forms, candidate messaging, and Recruiting REST APIs (`https://developer.personio.de/reference/get_v2-recruiting-applications`).

### 9. Preboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Pre-start Onboarding workflow templates triggered upon candidate hire or employee creation prior to the hire date, enabling digital contract execution via Personio e-signature, personal/tax/bank data submission, and IT/facility readiness tasks before day one.

### 10. Onboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Customizable **Onboarding** templates (`https://www.personio.com/product/onboarding/`) with relative deadlines (e.g., `-7 days` or `+30 days` from hire date), multi-owner step types (form input, document upload, task acknowledgement), equipment assignment attributes, and automated **Probation period** end-date reminders and review triggers.

### 11. Attendance
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **Time Tracking** (`https://www.personio.com/product/time-tracking/`) compliant with EU/ECJ working-time rulings, offering web start/stop timer, iOS/Android mobile app clock-in/out, configurable **geolocation** capture on mobile punches, break-duration validation rules, project/task time allocation, overtime balance accounts, and Attendances v2 REST API. Physical badge/biometric terminals connect via Marketplace hardware partners (e.g., Datafox, Dormakaba,igh/azeo).

### 12. Leave
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **Absence Management** (`https://www.personio.com/product/absence-management/`) supporting custom absence types, automated monthly/annual accrual policies, tenure adjustments, carry-over limits and cutoff dates, substitute/replacement selection, medical certificate upload mandates (including direct German **eAU** electronic sickness certificate retrieval from health insurers), and workplace-linked regional public holiday calendars.

### 13. Shift Management
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **Shift Planning** capability enabling managers to build shift schedules using reusable templates, automatically flag overlapping shifts, working-time violations, or approved absences, manage draft vs. published rotas, and push schedules to employees' Personio mobile app, alongside Marketplace connectors to specialized WFM suites (Shyftplan, Planday, Combo).

### 14. Payroll
- **Rating:** `PARTIAL`
- **Regional Coverage:**
  - **Germany Native Payroll & DATEV:** Offers **Personio Payroll** (`https://www.personio.com/product/payroll/`), an ITSG-certified native automated German payroll engine handling social security notifications, ELStAM tax communications, and payslips, plus officialcertified **DATEV LODAS** and **DATEV Lohn und Gehalt** data service integrations.
  - **UK & Europe Preliminary Payroll:** Provides **Preliminary Payroll** validation tables consolidating master data, salary, overtime, and absence deltas per legal entity into accountant-ready exports or direct integrations (e.g., Xero, Sage 50, Loket.nl, PayFit).
  - **India Coverage:** `NOT SUPPORTED` natively.

### 15. Statutory Compliance
- **Rating:** `PARTIAL`
- **Capabilities Verified:** Deep European localization—EU GDPR data hosting in EU data centers, ECJ/EU Working Time Directive attendance compliance, German ITSG/DATEV/eAU social security & tax standards, eIDAS electronic signatures, and EU Whistleblowing Directive compliance. Does **not** support Indian statutory payroll regimes (PF, ESI, PT, TDS).

### 16. Performance Management
- **Rating:** `VERIFIED - ADDON/INTEGRATION`
- **Capabilities Verified:** Native first-party **Performance & Development** (`https://www.personio.com/product/performance-development/`) and **Compensation Management** (`https://www.personio.com/product/compensation/`) add-on modules covering automated performance review cycles, 360-degree peer/upward/self/manager feedback, goal & OKR tracking, continuous feedback notes, job-level competency matrices, salary bands, real-time market compensation benchmarking, and structured merit/bonus review budgets.

### 17. Learning Management
- **Rating:** `PARTIAL`
- **Capabilities Verified:** Includes built-in **Training Management** within Performance & Development to organize internal/external training catalogs, invite participants, and track session attendance/compliance, while full SCORM/video e-learning LMS capabilities are delivered via Marketplace LMS integrations (360Learning, Docebo, Lepaya, Babbel, GoodHabitz).

### 18. Employee Self-Service
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Web ESS and native iOS/Android **Personio Mobile App** for clocking in/out, viewing schedules, requesting absences, uploading medical certificates, viewing/downloading monthly payslips, signing HR letters/contracts via eIDAS e-signature, participating in **Personio Surveys** (add-on), and submitting encrypted reports via **Personio Whistleblowing** (`https://www.personio.com/product/whistleblowing/`)—an anonymous reporting channel with password-protected postbox and case ticketing.

### 19. Employee Exit
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Employee termination action capturing termination type, notice date, last day of work, and contract end date; automated pro-rata recalculation of remaining vacation entitlement; **Offboarding** checklist templates for IT account deactivation, equipment recovery, and exit interviews; reference letter generation; and automated final payroll data handoff.

### 20. Reports
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Standard report templates (Headcount, FTE, Turnover, Absenteeism, Payroll history), **Custom Report Builder** supporting Point-in-Time and Timeframe queries across profile/absence/attendance/salary attributes, **People Analytics** (`https://www.personio.com/product/people-analytics/`) visual charts, XLSX/CSV exports, and programmatic `/company/custom-reports` REST API access (`https://developer.personio.de/reference/listreports`).

### 21. Integrations
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** 200+ Marketplace integrations across payroll/accounting (DATEV, Xero, Sage, TravelPerk), identity SSO/SCIM (Okta, Microsoft Entra ID, Google Workspace, Auth0), collaboration (Slack, Microsoft Teams), e-signature (native eIDAS + DocuSign/Skribble), public OAuth2 Client-Credentials REST API v1/v2 (`https://developer.personio.de/reference/authentication`), and HMAC-SHA256 signed **Webhooks** (`https://developer.personio.de/v2.0/reference/webhooks`).

### 22. Workflow Automation
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Centralized **Automations / Workflow Builder** (`https://www.personio.com/product/workflow-automation/`) supporting event and date triggers, multi-step conditional **Approval Workflows** (for absences, attendances, profile attribute proposals, contracts, and requisitions), role-based fallback/escalation rules, task reminders, and centralized execution activity logs.

---

## Competitor 18: Deel

**Positioning:** Global-first Workforce, Payroll, EOR, Contractor, HRIS, Talent, and IT Equipment platform operating across 150+ countries (including full native entity & payroll operations in India) for startups, scale-ups, and multinational enterprises.

### 1. Official Product Documentation
- **Rating:** `VERIFIED - NATIVE`
- **Domains Verified:**
  - Marketing, Product & Country Compliance Guides: `https://www.deel.com/` (including `https://www.deel.com/countries/india`)
  - Public Help Center: `https://help.letsdeel.com/` (publicly accessible client, EOR employee, Global Payroll employee, and contractor guides covering signup, entities, groups, PTO, payroll, workflows, and anonymous reporting).
  - Public Developer Portal: `https://developer.deel.com/` (public documentation for REST API v2, Sandbox `api-staging.letsdeel.com`, OAuth 2.0 / Organization Bearer Tokens, Contracts/EOR/Global Payroll/Timesheets/Time Off endpoints, SCIM API, and Webhooks).

### 2. Registration Process
- **Rating:** `VERIFIED - NATIVE`
- **Model:** Hybrid—provides both a **public self-serve signup flow** (`https://www.deel.com/signup` / `https://app.deel.com/signup`) where users choose account type (*I'm a Business* vs *I'm a Contractor / Employee*) and register via email/password or Google/SSO, and a sales-led *Book a Demo* flow for enterprise Global Payroll, EOR, and Deel Engage packages. (Deel HR core HRIS tier has historically been offered free up to documented headcount thresholds, though live EOR/payroll execution requires KYB verification rather than an anonymous sandbox trial).
- **Documented Client Signup & Onboarding Fields (`help.letsdeel.com`):** Work email, full name, password/SSO, company legal name, headquarters country, registration/tax ID, entity address, and intended hiring needs (Contractors, EOR, Global Payroll, Deel HR).

### 3. Company Onboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Step-by-step in-app Client Onboarding checklist documented on `help.letsdeel.com` (*How to Create a Deel Account as a Client and Complete the Onboarding*): (1) Legal Entity creation & KYB verification, (2) Organization Groups & Team setup, (3) Payment/funding method linking (ACH, SEPA, Wire, Wise, Brex, Mercury, Card), and (4) **Mass Import** CSV/XLSX bulk upload of direct employees, EOR workers, contractors, and historical documents.

### 4. Tenant Configuration
- **Rating:** `VERIFIED - NATIVE`
- **Multi-Entity & Group Architecture:** Single global organization housing multiple country-specific **Legal Entities** (for client-owned entities running Global Payroll or Deel HR) and administrative **Groups** (sub-units used to isolate contracts, billing/payment methods, approval chains, and admin visibility).
- **Permissions Architecture:** Tiered RBAC dividing **Organization Admins** (full tenant, entity, billing, and integration control) from **Group Admins** (scoped strictly to assigned Groups with granular roles such as Group Admin, Payer, Manager, or People Manager) and custom RBAC roles.

### 5. Organization Setup
- **Rating:** `VERIFIED - NATIVE`
- **Structural Elements (`Organization Settings > Org chart and structure`):** Multiple global Legal Entities, administrative Groups, custom multi-level organizational structures (Departments, Teams, Divisions, Business Units), Job Titles/Levels, Positions, Cost Centers, and linear/relational **Worker Relations** (Direct Manager $\rightarrow$ Direct Report, plus custom dotted-line/Mentor relations; circular hierarchies are blocked).
- **Org Chart:** Interactive visual **Org Chart** covering all worker types unified in one tree (Direct Employees, EOR Employees, PEO Employees, and Independent Contractors).

### 6. Employee Creation
- **Rating:** `VERIFIED - NATIVE`
- **Creation Methods & Unified Worker Types:**
  - **Employer of Record (EOR):** Guided localized EOR quote & contract wizard across 150+ countries (`https://www.deel.com/eor`) using Deel-owned local legal entities, dynamic country compliance forms (`/rest/v2/contracts` EOR country validations), cost/deposit breakdowns, and localized benefits.
  - **Global Payroll & Deel HR Direct Employees:** Direct employee creation tied to client-owned legal entities (`https://www.deel.com/hris`).
  - **Independent Contractors:** Fixed-rate, Pay-As-You-Go (time-based), and Milestone contractor contracts with localized tax/compliance shielding (`Deel Shield`).
  - **US PEO / US Payroll:** Co-employment and direct US payroll onboarding.
  - **Bulk & ATS Creation:** **Mass Import** CSV/XLSX wizard and automated `Person Without a Contract (PWAC)` pre-hire creation pushed via native ATS or Ashby/Greenhouse webhooks.

### 7. Employee Profile
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Unified global worker record housing personal demographics, localized statutory/tax identifiers (e.g., PAN/UAN in India, SSN in US, NIN in UK), KYC & Right-to-Work verification status, effective-dated contract & compensation amendment timelines, custom fields, equity grants, assigned IT hardware, and country-compliant document vaults.

### 8. Recruitment
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Offers native AI-powered **Deel ATS / Talent** integrated into Deel HR & Workforce Planning (requisition approvals, multi-job-board distribution, AI candidate screening, pipelines, and seamless contract conversion), alongside official turnkey webhook integrations with **Ashby**, **Greenhouse**, **Lever**, and **Workable** that auto-generate PWAC records upon offer creation.

### 9. Preboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Jurisdiction-specific pre-start Onboarding Trackers visible to both client admins and incoming workers before start date: dual-party or EOR localized employment contract drafting & built-in e-signing, identity/KYC & work-permit verification (including Deel Immigration visa sponsorship support), local bank & statutory tax form submission, background checks, and pre-day-one equipment ordering.

### 10. Onboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Automated Onboarding checklists by worker type and country, **Agentic Workflow** welcome sequences, global laptop/monitor procurement, pre-configuration, customs clearance, and doorstep delivery in 130+ countries (including India) via **Deel IT** (`https://www.deel.com/it`, formerly Hofy), SaaS app provisioning, and country-specific statutory **Probation period** tracking and extension/confirmation alerts.

### 11. Attendance
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **Deel Time Tracking** (`https://www.deel.com/time-tracking`) supporting web, iOS/Android mobile app, and Slack clock-in/out; configurable mobile **geofencing** radiuses; statutory break & rest tracking; custom overtime multipliers; timesheet submission & auto-approval rules across hourly EOR, Global Payroll, and Pay-As-You-Go contractor workers; and `/rest/v2/contracts/{id}/timesheets` API endpoints.

### 12. Leave
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Global Time Off / PTO engine (`help.letsdeel.com`) pre-loaded with country-specific statutory leave floors (annual, sick, maternity/paternity, bereavement) across 150+ jurisdictions, custom accrual & carry-over policies, localized regional public holiday calendars (including Indian national & state holidays), medical documentation uploads, Slack leave requests/approvals, and `/rest/time_offs` REST API sync.

### 13. Shift Management
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Integrated **Shift Scheduling** within Deel Time Tracking & Workforce Management enabling rotating shift templates, roster publishing, scheduled-vs-actual punch reconciliation, night-shift/cross-midnight & regional overtime differential calculations, and direct sync of approved shift hours into Deel Global Payroll gross-to-net runs.

### 14. Payroll
- **Rating:** `VERIFIED - NATIVE`
- **Global & India Payroll Coverage:**
  - **Deel Global Payroll (`https://www.deel.com/global-payroll`):** Native in-house payroll processing across 100+ countries (for companies with their own local legal entities), unifying gross-to-net engines, local tax filings, consolidated multi-currency funding, and global G2N variance reporting.
  - **Deel EOR Payroll:** Full payroll, tax withholding, benefits, and statutory remittances across 150+ countries via Deel's owned entities.
  - **Contractor Payouts:** 15+ withdrawal methods, 120+ currencies, Instant Card Transfers, Deel Card, and automated invoicing.
  - **India Coverage (`https://www.deel.com/countries/india`):** `VERIFIED - NATIVE` for **both** India EOR (hiring in India without an entity) and India Global Payroll (running payroll for a client's Indian Pvt Ltd/subsidiary).

### 15. Statutory Compliance
- **Rating:** `VERIFIED - NATIVE`
- **Global & India Statutory Compliance:** Built-in **Compliance Hub** with continuous legal monitoring across 150+ countries, AI compliance assistant, localized bilingual employment contracts, and misclassification protection. In **India**, Deel natively handles Employees' Provident Fund (**EPF/PF** & EPS), Employees' State Insurance (**ESI**), state-specific Professional Tax (**PT**), Income Tax / Tax Deducted at Source (**TDS** across Old vs. New Tax Regimes & investment declarations), Payment of Gratuity, Maternity Benefit Act, and state Shops & Establishments leave compliance.

### 16. Performance Management
- **Rating:** `VERIFIED - ADDON/INTEGRATION`
- **Capabilities Verified:** **Deel Engage** (`https://www.deel.com/engage`, built from the native integration of Zavvy) and **Deel Compensation** provide 360-degree performance review cycles, OKR & goal alignment, structured 1-on-1 check-ins, AI-assisted role competency frameworks & career paths, calibration matrices, and global compensation band management with multi-currency market benchmarking and pay equity reviews.

### 17. Learning Management
- **Rating:** `VERIFIED - ADDON/INTEGRATION`
- **Capabilities Verified:** **Deel Engage Learning** (`https://www.deel.com/engage`) provides a native AI-powered LMS add-on inside Deel supporting prompt-to-course AI authoring, SCORM & video modules, quizzes, automated compliance & onboarding training journeys, external L&D request/budget workflows, and centralized completion analytics.

### 18. Employee Self-Service
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Web portal and native iOS/Android **Deel Mobile App** supporting payslip & tax form downloads (e.g., Form 16 in India, W-2/1099 in US), multi-currency payout withdrawals, Deel Advance/Card (for eligible contractors), PTO & expense submissions, one-click localized employment verification letters, Deel Engage pulse surveys & Slack kudos/connections plugins, and built-in **Anonymous Reporting** (`help.letsdeel.com` — *Enabling Anonymous Reporting in Deel*) offering EU Whistleblower Directive-compliant encrypted submissions, 7-day acknowledgment tracking, and two-way anonymous chat.

### 19. Employee Exit
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Jurisdiction-governed **Offboarding** workflows enforcing local labor law notice periods, severance/gratuity calculations, and compliance reviews (especially mandatory for EOR terminations); automated final gross-to-net pay & accrued leave settlement; global courier pickup, data wiping, and warehousing of company laptops via **Deel IT (Hofy)**; automated SCIM identity deprovisioning; and exit surveys.

### 20. Reports
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Standard global payroll reports (Global Gross-to-Net, Employer Cost, Variance, Liability, Contractor Payments, Headcount/Turnover), custom report generator with entity/group/currency filters (`help.letsdeel.com` — *What Kinds Of Reports Can Be Generated On Deel?*), scheduled report deliveries, and CSV/XLSX/PDF exports.

### 21. Integrations
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native accounting/ERP general-ledger connectors (NetSuite, QuickBooks, Xero, Sage, SAP), ATS connectors (Ashby, Greenhouse, Lever), SSO & full **SCIM API** (`https://developer.deel.com/docs/scim-api`) for Okta, Microsoft Entra ID, Google Workspace, and OneLogin, Slack & Microsoft Teams apps, built-in e-signature + DocuSign, public REST API v2 (`https://developer.deel.com/docs/introduction`), and event **Webhooks** (`https://developer.deel.com/docs/webhooks-introduction`).

### 22. Workflow Automation
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Visual no-code **Workflow Builder / Agentic Workflows** (`https://www.deel.com/workflows`) under *Apps & Automation*, featuring event and date-offset triggers (contract signed, start date, probation end, PTO requested, anniversary), conditional branching by country/worker type/group, multi-step approval policies, automated Slack/email/Jira/task actions, and outbound webhook calls.

---

## Competitor 19: UKG Pro

**Positioning:** Tier-1 enterprise global HCM & Workforce Management suite (typically 500–50,000+ employees, combining UltiPro HCM heritage with Kronos / UKG Dimensions WFM and UKG One View global payroll).

### 1. Official Product Documentation
- **Rating:** `PARTIAL`
- **Domains Verified:**
  - Public Product, Capability & Hardware Specs: `https://www.ukg.com/` (and regional `https://www.ukg.in/`)
  - Public Developer Hub & OpenAPI References: `https://developer.ukg.com/` (publicly accessible documentation for UKG Pro HCM REST/SOAP APIs `/hcm`, UKG Pro WFM APIs `/wfm`, UKG Authentication `/authentication`, and UKG Webhooks `/webhooks`).
  - Customer-Gated Support & Admin Portal: `https://community.ukg.com/` (*The UKG Community* — detailed administrator configuration manuals, implementation playbooks, and release documentation require authenticated customer/partner credentials).

### 2. Registration Process
- **Rating:** `PARTIAL`
- **Model:** Strictly enterprise sales-led (`https://www.ukg.com/demo`); no self-serve tenant registration or unassisted free trial (guided video/interactive feature tours are offered after form intake).
- **Documented Public Intake Fields:** First Name, Last Name, Business Email, Phone Number, Company Name, Employee Count, Job Title, and Country.
- **Gated Items:** Enterprise tenant provisioning screens, environment topology setup, and internal bootstrap steps are `UNKNOWN / DEMO REQUIRED`.

### 3. Company Onboarding
- **Rating:** `UNKNOWN / DEMO REQUIRED`
- **Capabilities Verified:** Enterprise deployments are executed through structured **UKG Launch** / certified partner implementation methodologies involving dedicated test/staging tenants, configuration workbooks, parallel payroll testing, and bulk data migration utilities. Because UKG Pro does not expose self-serve initial company setup wizards in public unauthenticated docs, internal onboarding screen workflows are marked `UNKNOWN / DEMO REQUIRED`.

### 4. Tenant Configuration
- **Rating:** `VERIFIED - NATIVE`
- **Multi-Entity Architecture:** Multi-company, multi-country enterprise architecture supporting multiple **Component Companies** (distinct tax/FEIN/legal entities), **Pay Groups**, and multi-tier **Organization Levels** within a unified UKG Pro instance.
- **Permissions Architecture:** Granular Role-Based Security governing functional menu access, field-level visibility/masking (PII/SSN/compensation), row-level employee populations scoped by Component Company or Org Level hierarchy, and separated Web Service / OAuth API client permissions.

### 5. Organization Setup
- **Rating:** `VERIFIED - NATIVE`
- **Structural Elements:** Component Companies (Legal Entities), Locations/Worksites, up to multiple configurable **Organization Levels** (e.g., Region, Division, Department, Team, Cost Center/GL Segment), Job Codes & Job Families, Salary Grades/Step Tables, **Position Control** (headcount budgeting & incumbency management), and interactive visual Org Chart.

### 6. Employee Creation
- **Rating:** `VERIFIED - NATIVE`
- **Creation Methods:** Country-localized configurable **New Hire Wizards**, automated candidate-to-hire push from UKG Pro Recruiting/Onboarding, bulk import utilities, and programmatic SOAP/REST New Hire Web Services (`developer.ukg.com/hcm`).
- **Worker Types:** Supports regular full-time/part-time employees, multiple concurrent jobs/employments per person, seasonal/hourly workers, and tracked contingent/contractor personnel; UKG is **not** a native Employer of Record (EOR) entity.

### 7. Employee Profile
- **Rating:** `VERIFIED - NATIVE`
- **Data Architecture:** Enterprise Person-and-Employment relational model separating core person demographics from one or more employment/job records, exposed via `/personnel/v1/person-details` and `/personnel/v1/employees`.
- **Effective-Dated History & Documents:** Full effective-dated historical and retroactive audit trail across job, organization, status, and pay rate changes; extensible **Platform Configuration** custom fields/objects; and **UKG Pro Document Manager** (cloud DMS with retention schedules, compliance audit checklists, and bulk scanning/indexing).

### 8. Recruitment
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **UKG Pro Recruiting** (`https://www.ukg.com/solutions/capabilities/recruiting`) offering position-linked job requisitions, mobile-first branded career portals, job board distribution, candidate skill/experience matching, structured interview guides, background screening & assessment connectors, and digital offer management.

### 9. Preboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **UKG Pro Onboarding** (`https://www.ukg.com/solutions/capabilities/onboarding`) mobile-responsive pre-start portal launching immediately upon offer acceptance, enabling pre-hires to complete electronic compliance forms (e.g., W-4, Form I-9, direct deposit, policy acknowledgments), view company culture videos, and connect with onboarding buddies before day one.

### 10. Onboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Role-, location-, and company-targeted Onboarding checklists coordinating tasks across HR, IT, Facilities, and Managers; automated milestone check-in pulses; seamless transition into UKG Pro Learning compliance courses; and configurable probation/introductory review alerts.

### 11. Attendance
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Enterprise **UKG Pro Workforce Management** (`https://www.ukg.com/products/ukg-pro/workforce-management`, formerly UKG Dimensions) delivering web punch, mobile app punch with configurable **GPS geofencing** boundaries, and first-party **UKG InTouch DX** (`https://www.ukg.com/hardware-devices/time-clocks/ukg-intouch-dx`) smart hardware terminals supporting touchless badge (HID/RFID), biometric fingerprint/facial verification, meal/break & injury attestation prompts, offline punch caching, and real-time exception timecards.

### 12. Leave
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Enterprise Accrual & Leave Management engine within UKG Pro WFM supporting complex multi-tier accrual rules, tenure cascades, carry-over & forfeiture caps, leave-of-absence case tracking (including statutory medical/family leave such as US FMLA and regional equivalents), donated leave banks, and location-mapped public holiday calendars.

### 13. Shift Management
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Flagship **UKG Pro Workforce Management** AI-powered demand forecasting and automated shift scheduling, supporting 24/7 cross-midnight shift splitting, union/Collective Bargaining Agreement (CBA) rule enforcement, **fatigue management & mandatory rest-period validation**, skills/certification qualification checks, mobile open-shift bidding/shift swaps, and complex daily/weekly/consecutive-day overtime engines.

### 14. Payroll
- **Rating:** `PARTIAL`
- **North America Native Engine:** High-volume native gross-to-net payroll and tax filing engine (`https://www.ukg.com/products/ukg-pro/hcm`) for the **United States and Canada**, featuring continuous pre-check auditing, retroactive pay recalculation, complex garnishments, multi-jurisdiction reciprocity, and `/payroll/v1/pay-statements` APIs.
- **Global & India Payroll (`UKG One View`):** Multi-country payroll across **160+ countries**—including **India**—is unified through **UKG One View** (`https://www.ukg.com/products/ukg-one-view`, built following the Immedis acquisition), offering One View Connect, Managed, and Direct models that integrate localized in-country payroll calculations, tax compliance, and consolidated global payroll analytics/funding into UKG Pro.

### 15. Statutory Compliance
- **Rating:** `PARTIAL`
- **Capabilities Verified:** Deep native statutory compliance for US & Canada (federal/state/provincial/local tax filings, W-2/T4/ROE, ACA, EEO-1, FLSA, predictive scheduling laws). Global and **India statutory compliance**—covering Indian labor/shift laws in UKG Pro WFM (deployed heavily across Indian enterprises via `ukg.in`) and Indian PF, ESI, PT, and TDS payroll compliance via **UKG One View** in-country payroll engines—combines native WFM compliance rules with partner-backed local payroll engines.

### 16. Performance Management
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **UKG Pro Performance** and **UKG Pro Compensation** suites supporting cascading individual/team goals, continuous coaching & check-ins, configurable annual/mid-year & 360 multi-rater review workflows, 9-box talent calibration & succession planning, and matrix-based merit, bonus, and equity compensation cycles with budget controls and total rewards statements.

### 17. Learning Management
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **UKG Pro Learning** LMS supporting hierarchical training academies, SCORM/video/micro-learning courses, automated compliance & recertification tracking, on-the-job observational checklists, social & gamified learning leaderboards, dedicated mobile learning access, and skill mapping into the **UKG Talent Marketplace**.

### 18. Employee Self-Service
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Web ESS and native iOS/Android **UKG Pro Mobile App** delivering interactive pay statements, **"what-if" take-home paycheck simulators**, W-2/tax downloads, mobile punch & shift swapping, PTO requests, benefits enrollment, **UKG Talk** (employee communication feeds, clubs/groups, kudos/recognitions, polls), **UKG Employee Voice** engagement surveys, and **UKG HR Service Delivery (People Assist)** employee knowledge base & HR case ticketing. *(Dedicated anonymous external whistleblower hotlines typically integrate third-party ethics partners via UKG Marketplace).*

### 19. Employee Exit
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Guided Termination business processes capturing voluntary/involuntary separation codes, rehire eligibility, final pay & accrued leave payout calculations, automated offboarding task checklists, UKG Document Manager legal retention holds, and real-time webhook/SCIM triggers to revoke downstream IT access.

### 20. Reports
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Enterprise **UKG Pro Business Intelligence (BI)** (powered by embedded IBM Cognos Analytics) for custom pixel-perfect & ad-hoc cross-domain reporting, hundreds of standard compliance/payroll/WFM reports, **UKG People Analytics** (`https://www.ukg.com/resources/article/people-analytics`) with **Bryte AI** predictive flight-risk/DEI/labor insights, scheduled report bursting, CSV/XLSX/PDF/XML outputs, and Reporting-as-a-Service (RaaS) APIs.

### 21. Integrations
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** 350+ **UKG Marketplace** integrations across ERP/Finance (SAP, Oracle, Workday, NetSuite, Microsoft Dynamics), earned wage access (UKG Wallet / Payactiv), background checks & e-sign, SSO/SCIM identity providers, Slack/Teams, public **REST & SOAP APIs** (`https://developer.ukg.com/hcm` and `https://developer.ukg.com/wfm`) supporting Basic+CustomerApiKey and OAuth 2.0 Client Credentials (`https://developer.ukg.com/authentication`), and HMAC-secured **UKG Webhooks** (`https://developer.ukg.com/webhooks`).

### 22. Workflow Automation
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Configurable **Business Process Workflows** routing personnel actions (hire, job/pay change, promotion, termination, time-off, requisition) through conditional multi-step approval hierarchies, dynamic role/org-level routing, out-of-office delegation, mobile push/email reminders, and SLA escalations.

---

## Competitor 20: Dayforce (Ceridian Dayforce)

**Positioning:** Tier-1 enterprise single-application, single-database global HCM platform (typically 500–100,000+ employees) renowned for real-time **Continuous Payroll Calculation**, advanced Workforce Management, and completely public technical/admin documentation.

### 1. Official Product Documentation
- **Rating:** `VERIFIED - NATIVE`
- **Domains Verified:**
  - Marketing & Solution Pages: `https://www.dayforce.com/`
  - Public Product & Developer Help Portal: `https://help.dayforce.com/` (unusually transparent for an enterprise HCM: full administrator guides for *Org Setup*, *HR*, *WFM*, *Payroll*, *Talent*, and full *Dayforce RESTful Web Services Developer Guides* are publicly readable without login).
  - Developer Network Entry Point: `https://developers.dayforce.com/` (canonicalized into `help.dayforce.com/r/en-us/latest/Dayforce-RESTful-Web-Services-Developer-Guide/...`).
- **Gated Scope:** Customer support case portals, community forums, and live tenant instances require customer credentials.

### 2. Registration Process
- **Rating:** `PARTIAL`
- **Model:** Enterprise sales-led (`https://www.dayforce.com/en-us/request-demo`); no self-serve tenant signup or instant public free trial.
- **Documented Public Intake Fields:** First Name, Last Name, Business Email, Phone Number, Job Title, Company Name, Employee Size, Country, and Solution Interest.
- **Gated Items:** Internal cloud tenant provisioning tools and bootstrap screens are `UNKNOWN / DEMO REQUIRED`.

### 3. Company Onboarding
- **Rating:** `PARTIAL`
- **Capabilities Verified:** While initial enterprise provisioning is led by Dayforce Professional Services / SI partners, `help.dayforce.com` publicly documents the complete foundational configuration sequence: `Org Setup` (Legal Entities, Org Hierarchy, Locations/Sites, Jobs & Job Assignments), `Pay Setup` (Pay Groups, Pay Classes, Entitlements), Security Roles, and bulk XML/CSV HR Import specifications. Internal provisioning wizard UIs remain `UNKNOWN / DEMO REQUIRED`.

### 4. Tenant Configuration
- **Rating:** `VERIFIED - NATIVE`
- **Multi-Entity Single-Database Architecture:** Single unified database supporting multiple country-specific **Legal Entities** (`Org Setup > Org Payroll Setup > Legal Entity`). Every **Site** links to a Legal Entity, while child **Departments** inherit or explicitly link to an entity, enabling cross-border management in one instance.
- **Permissions Architecture (`System Admin > Roles`):** Fine-grained role-based access control governing feature/screen actions, field-level authorizations (read/write masking on pay/PII), location/org-tree data scoping, and explicit `HCM Anywhere > Web Services` API access flags.

### 5. Organization Setup
- **Rating:** `VERIFIED - NATIVE`
- **Structural Elements (Documented in `help.dayforce.com`):** Country-specific Legal Entities (FEIN/BN/tax IDs, effective dates, filing addresses), arbitrary multi-tier **Organization** trees (Corporate $\rightarrow$ Region $\rightarrow$ Site $\rightarrow$ Department), **Jobs** (generic duty/skill templates) and **Job Assignments** (site/department-specific instances), Pay Grades, **Position Management**, Cost Centers / Labor Metrics / Projects, and live visual **Org Chart**.

### 6. Employee Creation
- **Rating:** `VERIFIED - NATIVE`
- **Creation Methods:** Configurable XML-backed **Guided Hire / Candidate Hire Forms** routed through approval workflows, direct seamless transition from Dayforce Recruiting (same single database record—no sync middle-layer), bulk HR Import jobs, and `POST/PATCH` Employee RESTful Web Services.
- **Worker Types:** Supports primary and secondary/concurrent **Work Assignments**, salaried/hourly employees, unionized staff, and contingent/contractor records; Dayforce is **not** a native Employer of Record (EOR) entity across 160+ countries (uses ecosystem partners where EOR is required).

### 7. Employee Profile
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Unified **`People`** profile housing Personal, Contact, Employment Status, Work Assignments, Pay Rates, Tax/Compliance definitions, Skills/Certifications, and Documents. Built natively on an **effective-dated data model** supporting historical, retroactive, and future-dated records that automatically feed WFM scheduling and continuous payroll recalculation.

### 8. Recruitment
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **Dayforce Recruiting** (`https://www.dayforce.com/en-us/solutions/talent-management/recruiting`) featuring job requisition workflows tied to Jobs/Positions, branded mobile-friendly career sites, AI-assisted candidate matching and screening, interview scheduling, candidate communications, background check integrations, and dynamic offer letter generation/e-signing.

### 9. Preboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **Dayforce Onboarding** (`https://www.dayforce.com/en-us/solutions/talent-management/onboarding`) pre-start experience giving accepted candidates immediate mobile/web access before day one to submit electronic tax, banking, and statutory compliance forms, review company policies, watch welcome content, and view team directories.

### 10. Onboarding
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Policy-driven Onboarding checklists targeted by Legal Entity, Site, or Job Assignment; cross-departmental task routing for HR, IT equipment/access provisioning, and managers; automated assignment of Dayforce Learning courses; and probationary milestone tracking workflows.

### 11. Attendance
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Unified **Dayforce Time and Attendance** (`https://www.dayforce.com/en-us/solutions/workforce-management/time-and-attendance`) supporting web clock, mobile app clock with configurable **GPS geofencing** validation, and first-party **Dayforce Touch Clock** (`https://www.dayforce.com/en-us/solutions/workforce-management/time-clocks`) smart hardware terminals featuring biometric/facial verification, badge readers, meal/break attestation questions, camera capture, offline punch storage, and `EmployeePunches` REST APIs (`https://help.dayforce.com/r/en-us/latest/Dayforce-RESTful-Web-Services-Developer-Guide/RESTful-Add-and-Update-Employee-Punches`).

### 12. Leave
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **Time Away From Work (TAFW)** and **Entitlements** engine calculating real-time leave accruals on every shift/pay event, enforcing carry-over caps, tenure tiers, team blackout windows, statutory medical/parental leave rules, and site/country public holiday calendars, exposed via `RESTful Get Time Away from Work`.

### 13. Shift Management
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Enterprise **Dayforce Workforce Management** (`https://www.dayforce.com/en-us/solutions/workforce-management`) delivering AI/ML labor demand forecasting, automated budget- and skill-optimized shift generation, cross-midnight shift handling, real-time **fatigue management & minimum rest-between-shifts** punch blocking/alerts, complex union/CBA & predictive-scheduling premium rules, mobile shift bidding/swapping, and instant overtime calculation, exposed via `GET Employee Schedules`.

### 14. Payroll
- **Rating:** `PARTIAL`
- **Single-Engine Continuous Payroll (`https://www.dayforce.com/en-us/solutions/payroll`):** Signature real-time continuous calculation engine—gross-to-net pay, taxes, and deductions recalculate continuously as time punches or HR forms are saved, eliminating end-of-period batch waits and powering **Dayforce Wallet** (on-demand earned wage access). Native core engine covers **US, Canada, UK, Ireland, Australia, New Zealand, Singapore, and Mauritius** (with expanding regional native modules).
- **Global Pay & India (`https://www.dayforce.com/en-us/solutions/global-payroll`):** Extends payroll visibility and management across **160–200+ countries**—including **India**—via the **Dayforce Global Pay** partner network and regional APJ managed payroll engines (incorporating Ceridian's Excelity APJ capabilities), synchronizing local statutory gross-to-net results and payslips bi-directionally back into Dayforce.

### 15. Statutory Compliance
- **Rating:** `PARTIAL`
- **Capabilities Verified:** Continuous real-time tax, garnishment, remittance, ACA/FLSA/W-2/T4/RTI/STP, and labor rule compliance across core native jurisdictions. For **India**, Dayforce WFM & Core HR enforce local site shift/holiday/leave policies natively while Indian statutory payroll deductions and filings (**PF, ESI, PT, TDS**) are executed through Dayforce Global Pay's localized APJ/in-country payroll engines synced with Dayforce.

### 16. Performance Management
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **Dayforce Performance** (`https://www.dayforce.com/en-us/solutions/talent-management/performance`) and **Dayforce Compensation** (`https://www.dayforce.com/en-us/solutions/talent-management/compensation`) providing cascading OKRs/goals, continuous feedback & 1:1 meeting workspaces, 360-degree multi-rater appraisals, skill/competency tracking, succession & 9-box talent reviews, and rule-based merit/bonus/equity compensation worksheets with live payroll integration and pay equity analytics.

### 17. Learning Management
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Native **Dayforce Learning** (`https://www.dayforce.com/en-us/solutions/talent-management/learning`) embedded directly into the HCM platform, offering generative-AI course authoring from documents/prompts, SCORM & content partner hubs (e.g., Go1), automated compliance certification & expiration re-enrollment tied to WFM scheduling qualifications, and personalized skills-gap learning via **Dayforce Career Explorer**.

### 18. Employee Self-Service
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Web ESS and native iOS/Android **Dayforce Mobile App** providing real-time net-pay visibility, payslip & year-end tax document downloads, **Dayforce Wallet** on-demand earned pay transfers (where supported), mobile clock-in, shift swaps/bidding, TAFW requests, Guided Benefits Enrollment, **Dayforce Engagement** confidential/anonymous employee voice & pulse surveys, and HR Service Delivery case management. *(External statutory anonymous whistleblower hotlines for unauthenticated third parties typically connect via third-party ethics hotline partners).*

### 19. Employee Exit
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Guided **Termination Forms** routed via multi-step workflow approvals; offboarding asset & IT clearance checklists; immediate real-time continuous calculation of final pay, severance, and statutory accrued leave payouts; automated ROE/termination tax certificate generation; and exit survey triggers.

### 20. Reports
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Ad-hoc custom Report Designer querying the unified single database across HR, WFM, Payroll, and Talent without data warehouse lag; extensive standard compliance library; **Dayforce People Analytics** (`https://www.dayforce.com/en-us/solutions/reporting-and-analytics/people-analytics`) visual storyboards & benchmarks; scheduled SFTP/email delivery; CSV/XLSX/PDF/XML exports; and `RESTful Get Reports` API (`https://help.dayforce.com/r/en-us/latest/Dayforce-RESTful-Web-Services-Developer-Guide/RESTful-Get-Reports`).

### 21. Integrations
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** **Dayforce Integration Studio** (low-code integration connector framework), certified connectors for ERP/Finance (SAP, Oracle, NetSuite, Microsoft Dynamics 365, Workday), SSO/SCIM identity providers, Slack/Microsoft Teams, OAuth 2.0 token-secured **Dayforce RESTful Web Services** (`https://help.dayforce.com/r/en-us/latest/Dayforce-RESTful-Web-Services-Developer-Guide/Authentication`) covering Employees, Punches, Schedules, TAFW, and Reports, plus **Dayforce Event Services** (`https://help.dayforce.com/r/en-us/latest/Dayforce-Web-Services-Introduction-Guide/Event-Services`) for event-driven notifications alongside SFTP/polling architectures.

### 22. Workflow Automation
- **Rating:** `VERIFIED - NATIVE`
- **Capabilities Verified:** Visual **Workflow Configuration** engine routing guided XML/UI forms (New Hire, Job/Pay Change, Promotion, Termination, TAFW, Requisition) through conditional expression nodes, dynamic supervisory/position/role-based multi-step approvals, parallel/sequential routing, Message Center & mobile push reminders, and timed escalations.

---
