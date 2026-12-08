# eBook — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | eBook |
| **Full Marketplace Title** | eBook – Dash SaaS Add-On |
| **SEO Positioning Headline** | eBook Selling Platform for Digital Book Store Management |
| **Slug / Product ID** | `ebook-dash-saas-add-on` (WP ID: `25571`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #258 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 8 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 August 2025 |
| **Last Updated** | 15 June 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/ebook-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/ebook-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Ebook |
| **Captured Media Assets** | 23 Product Images · 47 Documentation Screenshots |
| **Documentation Depth** | 29 Sections · 4690 Words |

---

## 2. Core Add-On Function

Operates a self-hosted digital bookstore and eBook publishing platform covering genre categorization, author showcases, ISBN-indexed free and paid book catalogs, reader accounts, shopping cart checkout via Stripe and PayPal, and digital purchase libraries. It unifies storefront branding, promotional tagging, verified reader reviews, blogging, and customer inquiry tracking in one workspace.

### Primary Roles & Actors
- **Digital Bookstore Owner / Publisher Admin**
- **Registered Reader / eBook Buyer**
- **Author / Content Editor**
- **Storefront Marketing & Support Coordinator**

### Key Functional Capabilities
- Ebook Dashboard displaying QR storefront access, Copy Link button, four headline KPIs (Total eBooks, Active eBooks, Total Readers, Categories), and a comprehensive Module Statistics breakdown across books, authors, tags, contacts, and subscribers
- 10-section Theme Setup CMS controlling Brand/Welcome Card, Hero & Layout Banners, Free Book promo section, icon-based Tags (Bestsellers, New Releases, Popular, Trending), FAQ accordion, About Us, Newsletter, Contact Map, Social Links, and Custom Pages
- Structured Catalog Management pairing circular-icon Categories, rich Author profiles (bio, category, photo, average rating), and a three-tab Book creator (Details with ISBN Number/Tags, Pricing with Free Book toggle vs. Base Price, and Media)
- Self-service Reader accounts auto-created upon frontend registration providing instant Free eBook downloads, Stripe/PayPal cart checkout for paid titles, and persistent My Profile -> Purchase List access
- Verified post-purchase Reader Reviews updating book detail Reviews(n) counters and shop-wide star ratings alongside an integrated Blog CMS with URL slugs, tags, and author attribution
- Centralized Order details viewer, Newsletter Subscriber capture, and Contact Us inquiry workflow progressing through New, In Progress, Replied, and Closed statuses

### Cross-Module Ecosystem Touchpoints
`Account` · `Stripe` · `PayPal`

---

## 3. High-Level Add-On Flow

Administrators configure storefront branding, homepage banners, Free Book promotions, promotional tags, and legal pages under Theme Setup, then populate Categories and Author profiles. Publishers add digital titles via the three-tab Manage Books workflow (Details with ISBN and tags, Free vs. Paid Pricing, and Media files). Visitors browse by genre, author, or homepage tags, self-register into Manage Readers, download Free titles directly, or purchase Paid eBooks through Cart checkout via Stripe or PayPal. Orders populate Manage Orders and unlock downloads inside the reader's My Profile Purchase List; readers leave star ratings monitored in Manage Reviews, while inquiries and email signups feed Manage Contacts and Manage Subscribers.

```mermaid
flowchart TD
  A["Theme Setup & Catalog: Categories, Tags & Authors"] --> B["Publish eBooks (3-Tab: ISBN Details, Free/Paid Price, Media)"]
  B --> C["Visitor Browses Store via QR/Link & Registers Reader Account"]
  C --> D{"Book Pricing Type"}
  D -->|"Free eBook"| E["Instant Direct Download from Storefront"]
  D -->|"Paid eBook"| F["Add to Cart & Checkout via Stripe/PayPal"]
  F --> G["Auto-Generate Order & Unlock My Profile Purchase List"]
  G --> H["Reader Submits Verified Review to Updates Shop Ratings"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Catalog Taxonomy & Author Publication | Admin activates Categories, Tags, and Author profiles and saves an Active book in Manage Books | Indexes ISBN, pricing mode (Free/Paid), author foreign key, and homepage tag flags | Categories render as circular homepage icons, tags drive Popular Tags tabs, and book cards display author name and pricing across the Shop page |
| Self-Service Reader Enrollment | Visitor completes registration on the frontend storefront | Creates reader credentials and initializes My Profile Purchase List container | Reader automatically appears in backend Manage Readers list/grid views with an active Status toggle |
| Digital Order Checkout | Reader checks out paid eBooks from Cart using Stripe or PayPal | Validates payment gateway settlement, generates unique Order ID, and binds digital entitlements to the reader account | Order appears in Manage Orders with full Order Details modal and purchased titles immediately unlock in reader's Purchase List |
| Verified Review Posting | Logged-in reader who purchased a title submits a star rating and review comment | Associates review with reader and book IDs and recalculates book and author average ratings | Review populates Manage Reviews and updates Reviews(n) tab and star ratings on the Single Book Detail and Shop pages |
| Customer Inquiry Lifecycle | Visitor submits Contact Us form; Support admin updates status in Manage Contacts | Creates inquiry with default New status and tracks transitions through In Progress, Replied, and Closed | Inquiry status filterable by stage and Date Range gives support staff a closed-loop ticket queue |


---

## 5. Changelog & Version History

- **Published:** 25 August 2025 | **Last Updated:** 15 June 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.3` | April 3rd 2026 | Updated | Add-on : eBook Updated |
| `v6.7` | August 27th 2025 | Added | Add-on : eBook Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Social Watermarking, Expiring Signed Download URLs & Download Limits**
   Protect paid EPUB/PDF inventory from link-sharing piracy by generating short-lived signed download URLs, enforcing per-order download caps, and dynamically stamping buyer email/Order ID watermarks into PDF exports.

2. **[UX & UI] In-Browser Sample Chapter Preview & Built-In EPUB/PDF Reader**
   Allow prospective buyers to preview a configurable first-10% sample inside an embedded reader modal before buying, and let registered readers resume reading directly inside My Profile with synced bookmarks.

3. **[Workflow & Automation] Author Royalty Calculations, Promo Coupons & Book Bundles**
   Extend Manage Authors with configurable royalty percentages per book (auto-calculating author payables from Manage Orders), plus coupon codes and multi-book series bundle discounts at checkout.

4. **[Architecture & API] ISBN Metadata Lookup API & Core Accounting Revenue/Tax Sync**
   Add ISBN-13 auto-lookup (OpenLibrary/Google Books) in the Details tab to pre-fill bibliographic data, and auto-post digital goods VAT/sales tax and Stripe/PayPal settlements to the Core Account ledger.

5. **[Master HRMS Integration] Editorial Staff Workflow & Freelance Author Royalty Contractor Payouts**
   Connect bookstore editors, proofreaders, and contracted authors to Master HRMS so manuscript review milestones and quarterly eBook royalty statements flow into HRMS contractor payout runs.
