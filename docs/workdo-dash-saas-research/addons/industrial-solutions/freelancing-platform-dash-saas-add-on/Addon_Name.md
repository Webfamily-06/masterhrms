# Freelancing Platform — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Freelancing Platform |
| **Full Marketplace Title** | Freelancing Platform – Dash SaaS Add-On |
| **SEO Positioning Headline** | Freelance Marketplace Software for Client and Gig Matching |
| **Slug / Product ID** | `freelancing-platform-dash-saas-add-on` (WP ID: `27234`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #178 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 19 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 15 September 2025 |
| **Last Updated** | 29 May 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/freelancing-platform-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/freelancing-platform-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FreelancingPlatform |
| **Captured Media Assets** | 37 Product Images · 60 Documentation Screenshots |
| **Documentation Depth** | 54 Sections · 7939 Words |

---

## 2. Core Add-On Function

The Freelancing Platform Add-On converts WorkDo Dash SaaS into a complete two-sided gig and talent marketplace where clients post jobs, verified freelancers submit applications, and platform operators monetize engagements via category-level fixed and percentage fees. It orchestrates end-to-end financial safety through dedicated client and freelancer wallets, held escrow balances with full dispute-resolution timelines, and admin-controlled withdrawal approvals. Bundled with a rich multi-section marketing storefront, KYC document verification engine, skill demand intelligence, and SEO blog CMS, it empowers organizations to launch and govern a branded marketplace from one workspace.

### Primary Roles & Actors
- **Marketplace Platform Administrator**
- **Escrow & Dispute Resolution Officer**
- **Hiring Client / Employer**
- **Independent Freelancer / Talent**
- **Content & SEO Manager**

### Key Functional Capabilities
- Marketplace Dashboard featuring Welcome Card with QR Code & Copy Link, live KPI cards (Total Freelancers, Total Clients, Total Jobs, Escrow Amount), and a 6-month Jobs & Applications Trends chart
- Complete Marketplace Storefront & KYC CMS covering Brand, Hero Banner, Why Choose Us, Dual Freelancer/Client Side Banners, Testimonials, About Us/Mission/Team, FAQ, 3-Channel Contact Support (Email/Phone/Live Chat), Business Hours, Custom Pages, and configurable Verification Documents (formats, max size, required flags)
- Monetizable Taxonomy & Skill Intelligence managing Job Categories (with Client Fixed Charge, Client %, Entry/Mid/Senior salary bands, skills/tags), Job Sub Categories, and Job Demand Skills (Demand %, Demand Level, Min/Max Salary Range)
- Full Job Lifecycle & Applicant Governance filtering jobs by Category, Status (Active, Inactive, Closed, Assigned, In Progress, Completed, Cancelled), Job Type, Salary Type, and Employment Type with inline View Applications and status transitions
- Dedicated Client & Freelancer 360 Management enabling account verification badges, account suspension, spending/earnings visibility, posted/assigned job lists, wallet histories, and mutual reviews
- Escrow Wallets, Dispute Resolution & SEO Blog Engine freezing job funds through Created -> Held -> Dispute Raised -> Escrow Disputed -> Dispute Resolved -> Settled timelines, governing payout withdrawals, and driving organic acquisition via SEO-tagged Manage Blogs

### Cross-Module Ecosystem Touchpoints
`Account` · `Project` · `Projects` · `System Setup` · `Stripe` · `PayPal`

---

## 3. High-Level Add-On Flow

Setup starts in System Setup to brand the public marketplace (Brand, Hero, Dual Client/Freelancer Banners, Why Choose Us, About/Team, Contact Support, Business Hours, Custom Pages) and define Verification Documents (accepted formats, max file size, required flags) that dynamically populate user KYC upload slots. Admins then establish marketplace economics in Job Categories (configuring client fixed and percentage platform fees plus entry/mid/senior salary benchmarks), Job Sub Categories, and Job Demand Skills. In operation, clients and freelancers register, complete document verification for trust badges, deposit funds into wallets, and transact via Manage Jobs (posting, applying, hiring, and progressing from Active through Assigned, In Progress, and Completed). Job payments freeze automatically inside Manage Escrow Wallets until milestone delivery or admin dispute resolution settles funds into the freelancer's wallet for admin-approved withdrawal, while Manage Blogs drives SEO traffic and dashboard trend charts track 6-month marketplace liquidity.

```mermaid
flowchart TD
  A["Configure Storefront CMS, KYC Docs & Fee Categories"] --> B["Verify Clients & Freelancers & Fund Wallets"]
  B --> C["Post Categorized Job, Review Applicants & Hire"]
  C --> D["Lock Job Payment in Escrow Wallet (Held)"]
  D --> E{"Delivery & Review"}
  E -->|"Approved"| F["Settle Escrow to Freelancer Wallet"]
  E -->|"Dispute Raised"| G["Admin Resolves Escrow Dispute"]
  G --> F
  F --> H["Freelancer Requests Payout & Admin Approves"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Dynamic KYC Document Slot Injection | Admin creates an active Verification Document specifying Document Name, Type, Required status, accepted Formats, and Max Size | Registers document policy into marketplace verification rules for Client and Freelancer onboarding profiles | Automatically renders corresponding validated upload slots inside user Verification profiles and enables admin Verification Badge sign-off |
| Category Fee & Skill Taxonomy Binding | Admin configures Job Categories (Client Fixed Charge, Client %, Salary Bands, Skills) and Job Sub Categories | Stores commission formulas and hierarchical category-to-subcategory mappings | Populates cascading frontend job-posting selectors, displays typical pay rates, and applies platform commission calculations to posted engagements |
| Job Status Lifecycle & Applicant Review | Admin or Client clicks View Applications or Update Status (Active, Inactive, Closed, Assigned, In Progress, Completed, Cancelled) | Validates selected job state transition and links chosen freelancer engagement | Updates job badge across Manage Jobs, Client/Freelancer Details Assigned Jobs tables, and 6-month Dashboard trend metrics |
| Escrow Hold, Dispute & Settlement Timeline | Job funds enter Escrow, a party raises a dispute, or Admin resolves and settles the escrow record | Freezes funds across both Client and Freelancer wallets and appends immutable timeline events (Created -> Held -> Dispute Raised -> Escrow Disputed -> Dispute Resolved -> Settled) | Displays frozen balance in wallets, exposes dispute evidence inside Manage Escrow Wallets, and credits released net balance upon settlement |
| Account Suspension & Governance Action | Admin clicks Suspend on a Client or Freelancer record in Manage Clients or Manage Freelancers | Updates user account status to Suspended, restricting marketplace activity while preserving historical transactions and reviews | Updates status indicator in user table and surfaces suspension state on Client/Freelancer 360 profile views |


### Documented State Transitions
- Status from the dropdown

---

## 5. Changelog & Version History

- **Published:** 15 September 2025 | **Last Updated:** 29 May 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.6` | May 29th 2026 | Updated | Add-on : Freelancing Platform Updated |
| `v6.8` | October 9th 2025 | Added | Add-on : Freelancing Platform Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Double-Entry Ledger & Milestone-Based Partial Escrow Releases**
   Escrow currently models a single lump-sum Escrow Amount per job. Upgrade wallets and escrow to a strict double-entry immutable accounting ledger supporting multi-milestone partial releases, hourly timesheet escrow billing, and automated Stripe Connect / PayPal Payouts API disbursements upon withdrawal approval.

2. **[Security & Compliance] Automated KYC/AML Sanctions Screening & Tax Form (W-9/W-8BEN) Collection**
   Manual document uploads in Verification Documents do not prevent identity spoofing or tax non-compliance. Integrate automated ID/liveness KYC verification webhooks, enforce threshold-based tax form collection before approving withdrawals, and store KYC IDs in encrypted vaults with strict view auditing.

3. **[Workflow & Automation] Structured Dispute Arbitration Evidence Room & SLA Auto-Release**
   When an Escrow moves into Dispute Raised, provide a structured arbitration thread with milestone deliverable snapshots, split-payout resolution sliders (e.g., 60% freelancer / 40% client refund), and configurable 7-to-14-day auto-release timers when clients go unresponsive after work submission.

4. **[UX & UI] Live Freelancer Matching Score & Real-Time In-Platform Messaging Guardrails**
   Leverage the rich Skills/Tags and Job Demand Skills metadata already collected to rank incoming Job Applications by skill-match percentage, rate fit, and verified rating—while adding real-time chat with off-platform payment-leakage detection.

5. **[Master HRMS Integration] Contingent Workforce & External Contractor Pool Bridge**
   Allow enterprises running Master HRMS to use the Freelancing Platform as an internal/external contingent talent cloud—syncing hired freelancers into HRMS Contractor profiles, NDA/contract compliance tracking, and Project Management deliverables without duplicating vendor onboarding.
