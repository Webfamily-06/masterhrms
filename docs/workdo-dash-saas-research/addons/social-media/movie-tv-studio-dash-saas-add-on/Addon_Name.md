# Movie & Tv Studio — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Movie & Tv Studio |
| **Full Marketplace Title** | Movie & Tv Studio – Dash SaaS Add-On |
| **SEO Positioning Headline** | Film and TV Production Management Software for Studios |
| **Slug / Product ID** | `movie-tv-studio-dash-saas-add-on` (WP ID: `12497`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #205 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 14 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 30 April 2024 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/movie-tv-studio-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/movie-tv-studio-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TVStudio |
| **Captured Media Assets** | 8 Product Images · 48 Documentation Screenshots |
| **Documentation Depth** | 37 Sections · 4689 Words |

---

## 2. Core Add-On Function

The Movie & TV Studio Add-On is a complete, white-label OTT streaming website builder and digital video storefront embedded inside WorkDo Dash SaaS (demonstrated under the 'ShowBuzz' storefront blueprint). It pairs an end-to-end CMS and visual branding engine (logos, hero banners, homepage Featured/Trending/Coming Soon/Services blocks, About Us, Team, FAQs, Custom Pages) with a full transactional media catalog supporting Movies, TV Shows, Seasons/Episodes, Categories/Subcategories, Playlists, shopping cart checkout, discount coupons, customer accounts, order history, reviews, blogs, and newsletter subscribers. At $69 with 48 documentation screenshots and updates through v7.2, it functions as a turnkey vertical SaaS product rather than a simple social connector.

### Primary Roles & Actors
- **Studio Platform Administrator**
- **Content Catalog & Merchandising Editor**
- **Marketing & Promotions Manager (Coupons, Blogs, Newsletters)**
- **Registered Streaming Customer / Viewer**
- **Public Website Visitor**

### Key Functional Capabilities
- Executive Studio Dashboard featuring a shareable website QR code, Copy Link button, 8 summary KPI cards (Total Content, Total Customers, Total Orders, Total Reviews, Public Content, Coming Soon, Active Customers, Total Playlists), and a Monthly Performance line chart tracking content and order growth
- Comprehensive System Setup CMS managing Brand Settings (Header/Footer Logo, Favicon, Site Title, Copyright), Dashboard Welcome Card, Hero Banner, Homepage sections (Featured, Trending, Blog, Coming Soon Banner with release date, Our Services), About Us (Our Story, Stats, Team Members), Footer Social Links & Newsletter, Support FAQs, Page Titles, and Custom Pages with URL slugs
- Multi-level taxonomy and curation across Categories (Name, Image, Description), Sub Categories, and rich-text Playlists that automatically power storefront filter dropdowns
- Full Movie & TV Show Content Manager with two-tab creation (Content & SEO Settings), Movie vs TV Show type selection, Seasons/Episodes, poster/duration/language/release date, and merchandising toggles (Is Free, Has Discount, Has Preview, Is Trending)
- Integrated e-commerce storefront & engagement stack covering Shopping Cart, Checkout with automatic Coupon code discounts (usage limits & expiry), Order tracking, Customer account controls, Customer Reviews, Blog articles, Support contact messages, and Newsletter subscriptions

### Cross-Module Ecosystem Touchpoints
`Account` · `Invoice` · `System Setup`

---

## 3. High-Level Add-On Flow

Setup begins in the Studio System Setup console where administrators configure branding (logos, favicon, site title), customize the backend Welcome Card, design the public Hero Banner and homepage modules (Featured/Trending/Blog headings, Coming Soon promo banner, Our Services), populate About Us (Story, Stats, Team), Footer social links and newsletter box, Support FAQs, per-page titles, and slug-based Custom Pages (e.g., /privacy-policy). Next, content editors create Categories, Sub Categories, and Playlists, then populate Manage Contents (switching between Movie and TV Show types, attaching posters, pricing, SEO metadata, and flags like Is Free, Has Discount, Has Preview, or Is Trending) alongside promotional Coupons. On the live storefront (accessible via the dashboard QR code or copied URL), visitors filter titles by genre/category/subcategory/playlist/price, watch free titles immediately, or add paid titles to cart, apply coupon codes at checkout, view order history in their customer account, submit reviews, and subscribe to newsletters—while every order and engagement metric feeds back into the Studio Dashboard's 8 KPI cards and Monthly Performance chart.

```mermaid
flowchart TD
  A["Configure Brand Banners CMS Pages and Taxonomy"] --> B["Publish Movies and TV Shows with Pricing and SEO"]
  B --> C["Create Discount Coupons and Share Storefront QR"]
  C --> D["Visitor Filters Storefront by Genre Playlist Price"]
  D --> E{"Free or Paid Content"}
  E -->|"Free"| F["Stream Content Immediately and Post Review"]
  E -->|"Paid"| G["Add to Cart Apply Coupon and Complete Checkout"]
  G --> H["Unlock Account Library and Update Dashboard KPIs"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| CMS Brand & Homepage Configuration | Admin updates Brand Settings, Banner Settings, Homepage Coming Soon/Our Services blocks, or Custom Pages and clicks Save Changes | Persists storefront CMS assets, slug routes (lowercase + hyphens), and toggle visibility flags into the tenant studio schema | Immediately reflects updated logos, hero banners, custom URL pages, FAQs, and footer social links on the live streaming storefront |
| Taxonomy & Playlist Publishing | Editor creates a Category (with image), Sub Category (bound to parent), or Playlist (rich-text description) | Validates parent-child category relationships and updates searchable lookup tables | Adds the record to the admin management table and instantly populates the Category, Subcategory, and Playlist filter dropdowns on the public listing page |
| Movie / TV Show Content Creation | Editor submits the two-tab Manage Contents form (Content + SEO Settings) with Movie/TV Show type, poster, pricing, and flags (Is Free, Has Discount, Has Preview, Is Trending) | Validates content metadata, persists poster media and SEO meta fields, and indexes merchandising placement flags | Displays the title in the 9-column Contents table (Poster, Title, Type, Category, Subcategory, Playlist, Price, Status, Actions) and routes Trending/Featured items onto the homepage |
| Multi-Facet Table Filtering | Admin selects Status or category dropdown filters on Contents, Orders, Customers, or Coupons tables and clicks Apply (or Clear) | Executes filtered server-side query across Order Number, Customer, Payment Method, Coupon Usage/Expiry, or Content Status | Updates the paginated table view with matching records or resets all active filters cleanly on Clear |
| Customer Cart Checkout & Coupon Redemption | Customer adds paid movies/shows to cart, enters a Coupon Code, and completes checkout | Validates coupon expiry, usage limits, and discount type/value, computes Subtotal - Discount = Total, records the Order, and grants content entitlements | Unlocks purchased titles inside the Customer Account Order History and increments Total Orders and Monthly Performance chart data on the Studio Dashboard |


### Documented State Transitions
- Status from the respective dropdowns, then click Apply to filter the data or Clear to reset it
- Status from the dropdown, then click Apply to filter the data or Clear to reset it
- Status from the respective dropdowns, then click Apply to filter the data or Clear to reset it

---

## 5. Changelog & Version History

- **Published:** 30 April 2024 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.2` | March 19th 2026 | Updated | Add-on : Movie & Tv Studio Center Updated |
| `v5.8` | January 28th 2025 | Updated | Add-on : Movie & Tv Studio Updated |
| `v4.1` | May 17th 2024 | Added | Add-on : Movie & Tv Studio Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Adaptive HLS/DASH Transcoding, Signed Cloud CDN URLs & Watch-Progress Sync**
   Prevent direct MP4 URL scraping and buffering by offloading uploaded video assets to an adaptive HLS/DASH transcoding pipeline (e.g., Cloudflare Stream or AWS MediaConvert) served via short-lived signed playback tokens, paired with persistent resume-watching playback timestamps per customer.

2. **[Workflow & Automation] Recurring Subscription Tiers (SVOD) & Rental Windows Alongside One-Time Purchase**
   Expand monetization beyond cart-based transactional purchases (TVOD) to support recurring Monthly/Annual All-Access Subscriptions (SVOD), 48-hour timed Rentals, and automated Coming Soon release-day email notifications to subscribed viewers.

3. **[UX & UI] Fix Merchandising Copy ('Is Trending'), Live CMS Split-Preview & Bulk Episode Importer**
   Correct the 'Is Trading' flag label to 'Is Trending', provide a live side-by-side storefront preview inside System Setup so admins do not guess how banners look before saving, and add a bulk Season/Episode CSV or drag-and-drop uploader for multi-season TV series.

4. **[Security & Compliance] Concurrent Stream Limits, Geo-Licensing & Age-Rating Content Gates**
   Add device/session concurrency controls to curb paid account sharing, country-level geo-blocking rules for distribution licensing compliance, and parental PIN / maturity rating gates on the streaming storefront.

5. **[Master HRMS Integration] Repurpose OTT Architecture for an Enterprise Corporate Learning & Town-Hall Streaming Hub**
   While commercial cinema sales sit outside core HR, reuse this proven OTT catalog, playlist, episode, and review engine inside Master HRMS as a white-label Internal Corporate Media & Micro-Learning Academy—enabling SSO-gated executive town halls, departmental training series, compliance watch-completion tracking, and employee Q&A.
