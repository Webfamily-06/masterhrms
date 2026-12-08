# Influencer Marketing — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Influencer Marketing |
| **Full Marketplace Title** | Influencer Marketing – Dash SaaS Add-On |
| **SEO Positioning Headline** | Influencer Marketing Management for Creator Campaigns |
| **Slug / Product ID** | `influencer-marketing-dash-saas-add-on` (WP ID: `24610`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #237 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 10 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 10 July 2025 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/influencer-marketing-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/influence-marketing-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=InfluencerMarketing |
| **Captured Media Assets** | 21 Product Images · 57 Documentation Screenshots |
| **Documentation Depth** | 45 Sections · 5425 Words |

---

## 2. Core Add-On Function

Operates a full two-sided creator marketplace enabling brands to fund wallets, launch sponsored marketing campaigns, and review creator proposals while influencers discover live briefs, submit rate proposals, earn campaign payouts, and request bank withdrawals. Administrators control marketplace branding, category/tag taxonomies, campaign approvals, participant oversight, and payout disbursements from a centralized panel.

### Primary Roles & Actors
- **Marketplace Platform Administrator**
- **Brand Account Manager**
- **Influencer / Content Creator**
- **Finance & Payout Moderator**

### Key Functional Capabilities
- Complete 11-section Theme Setup CMS (Brand, Hero Banner with stats, Platform icons, How It Works steps, purple CTA banner, About Us, Social Links, FAQ, Testimonials, Contact Map, Custom Pages) with responsive and RTL UI support
- System Setup for color/icon-coded Categories and Tags that govern homepage discovery, campaign categorization, and creator filtering
- Self-service Brand Portal with wallet deposits (Stripe/PayPal), balance and spend telemetry, campaign creation (budget, duration, platforms), application review, favorites list, and post-campaign creator reviews
- Self-service Influencer Portal supporting campaign discovery, personalized applications (proposed platform, rate, pitch), application status tracking, earnings/withdrawal history, and reputation reviews
- Admin governance queues for Manage Campaigns (Pending -> Accept/Reject -> Active -> Complete), Manage Participants (Approved/Rejected), and separate Brand vs. Influencer Transaction ledgers
- Structured Manage Withdrawal Requests queue surfacing creator bank details, requested amount, submission date, internal notes, and Pending-to-Accepted payout confirmation

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup` · `Stripe` · `PayPal` · `Assets`

---

## 3. High-Level Add-On Flow

Admins first configure marketplace storefront themes, social platforms, categories (with colors/icons), and tags under Theme Setup and System Setup. Brands and influencers self-register on the public frontend, auto-populating Manage Brands and Manage Influencers. Brands deposit funds via Stripe or PayPal (recorded in Brand Transactions) and submit marketing campaigns; admins approve Pending campaigns to make them live on the marketplace. Influencers submit rate and platform proposals tracked in Manage Participants, brands approve collaborations and leave reviews upon completion, creator earnings post to Influencer Transactions, and influencers submit payout requests processed by admins in Manage Withdrawal Requests.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Marketplace Onboarding | Brand or Influencer completes public frontend signup and profile configuration | Creates marketplace account, binds selected category/tags, and initializes zero-balance wallet | Account automatically appears in Manage Brands or Manage Influencers list/grid views with an admin Status toggle |
| Brand Funding & Campaign Moderation | Brand deposits funds via Stripe/PayPal and submits a new campaign; Admin clicks Accept or Reject | Records gateway Trx ID credit to brand balance and transitions campaign from Pending to Active or Rejected | Approved campaign publishes immediately to the public marketplace and trending homepage carousel; Rejected campaigns remain hidden |
| Creator Application & Participation | Influencer submits a proposal with platform and rate; Brand approves or rejects application | Generates Participant No linking Campaign, Influencer, Brand, and agreed Amount | Participant row updates to green Approved or red Rejected badge in Manage Participants and updates creator dashboard status |
| Campaign Completion & Earnings Credit | Admin clicks Complete on an Active campaign after deliverables conclude | Finalizes campaign lifecycle and posts earned credit entry to Influencer Transactions | Creator wallet balance increments and green Earned transaction row becomes visible in Influencer Transactions |
| Creator Payout Processing | Influencer submits withdrawal request and Admin verifies bank details and marks request Accepted | Logs payment date, internal processing notes, and debit withdrawal transaction against influencer wallet | Withdrawal badge transitions from yellow Pending to blue Accepted and red Withdrawn entry posts to Influencer Transactions |


### Documented State Transitions
- Status from the respective dropdowns, then click Apply to filter the data or Clear to reset it
- Status from the dropdown, then click Apply to filter the data or Clear to reset it
- Status from the dropdown, then click Apply to filter the data or Clear to reset it
- Status from the dropdown, then click Apply to filter the data or Clear to reset it

---

## 5. Changelog & Version History

- **Published:** 10 July 2025 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Influencer Marketing Add-on : Influencer Marketing Updated |
| `v7.2` | March 19th 2026 | Updated | Add-on : Influencer Marketing Center Updated |
| `v6.5` | July 14th 2025 | Added | Add-on : Influencer Marketing Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Deliverable Proof Submission & Escrow Milestone Release**
   Add a campaign deliverable submission step (draft URL, live post link, engagement screenshots) where Brand approval automatically releases escrowed funds from Brand balance to Influencer wallet instead of relying on manual admin Complete clicks.

2. **[Security & Compliance] Immutable Double-Entry Wallet Ledger (Remove Transaction Delete)**
   Remove the Delete action on Influencer Transactions and Brand Transactions, replacing it with immutable reversal/adjustment journal entries, plus collect creator tax compliance data (W-9/1099/VAT/TDS) before enabling withdrawals.

3. **[Architecture & API] Automated Social Graph & Campaign ROI Verification APIs**
   Integrate Instagram Graph, TikTok Creator, and YouTube Data APIs to verify authentic follower counts, audience demographics, and real-time post views/CTR during influencer vetting and post-campaign ROI reporting.

4. **[UX & UI] Marketplace KPI Dashboard Replacement & In-App Negotiation Chat**
   Replace the mismatched blog-metric widgets documented on the admin dashboard with real GMV, active escrow balance, pending payout liability, and campaign fill-rate KPIs, and add threaded brand-influencer brief negotiation messaging.

5. **[Master HRMS Integration] External Creator Vendor Onboarding & Marketing Budget Cost-Center Sync**
   Synchronize approved influencers as external contractors/vendors in Master HRMS & Accounting so campaign payouts map to Marketing department cost centers and automated compliance withholding schedules.
