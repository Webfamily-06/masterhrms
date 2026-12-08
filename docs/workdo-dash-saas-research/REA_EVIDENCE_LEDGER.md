# Reverse-Engineer-Anything (REA) Evidence Ledger — WorkDo Dash SaaS Research

## 1. Investigation Scope & Methodology
This research used the **REA (`reverse-engineer-anything` v7.0.0, skill v63)** MCP workflow alongside controlled browser DOM extraction to reverse-engineer the entire **WorkDo Dash SaaS Add-Ons** ecosystem (`https://workdo.io/product-category/dash-saas-add-ons/`) before designing and executing the next Master HRMS application phase.

## 2. Captured REA Evidence Records (Controlled Browser Replay)
Exported portable evidence bundle: `rea-workdo-baseline-evidence.json` (3.94 MB, 21 records, 0 unresolved unknowns).

| Target Observed | REA Operation | Evidence ID | Authority | Key Observations |
| --- | --- | --- | --- | --- |
| Catalog Page 1 (`/product-category/dash-saas-add-ons/`) | `capture_browser_scenario` | `ev_7afc72502c4a2028dba25c51b02b7ecf273898f763f6dfc779b82b2bb9511092` | `controlled-replay` | Verified 18 subcategories summing to 328 unique add-ons + 1 Complete Bundle (=329), WooCommerce Storefront server-rendered DOM, 143 network transactions, WP REST & AJAX endpoints. |
| Catalog Page 2 (`/product-category/dash-saas-add-ons/page/2/`) | `capture_browser_scenario` | `ev_6b8d3129cb4d424e874944e03e7f166f4e330c76e19ad230983fa442c2221879` | `controlled-replay` | Confirmed deterministic server-rendered pagination (`26` items per page). |
| Sample Product Page (`recruitment-dash-saas-add-on`) | `capture_browser_scenario` | `ev_660ef1420d884297a7f49e4ef1652e0c94ea19397e2504cbed6b49e84554dbbe` | `controlled-replay` | Confirmed product DOM structure (`#product-2922`, `product_cat-*`, `#tab-item_details`, `#tab-reviews`, `#tab-comments`, `#tab-supports`, `View Add-On Documentations` link, and `.webp` screenshot carousel). |
| Sample AI Product Page (`ai-business-advisor-dash-saas-add-on`) | `capture_browser_scenario` | `ev_61dd878c5da045bdafe9a8f62db36760ed5d31ddbd9cf8ef2fc77c20bb7d6f1b` | `controlled-replay` | Confirmed free/discounted pricing markup, AI provider prerequisite notes, and multi-module data integration specs. |
| Sample Documentation Page (`recruitment-integration-in-dash-saas`) | `capture_browser_scenario` | `ev_8566bc4335113c8df9542e6d1d02b7baa75c91c7e0236b23d3ce87009639b3a3` | `controlled-replay` | Confirmed full `.document-description-section` walkthrough schema, dropdown cross-module dependencies, table columns, status transitions, and 32 inline workflow screenshots. |
| Dash SaaS Core Overview & User Manual | `capture_browser_scenario` | `rea-workdo-baseline-evidence.json` | `controlled-replay` | Located the master changelog URL and core workspace/admin dashboard flows. |
| Master Changelog (`/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/`) | `capture_browser_scenario` | `ev_1457ff99ea51d3252dfd194ac53cc395fa0bfba645c53b79cd7befa46708c950` | `controlled-replay` | Captured full 71-version timeline (`v8.7` Nov 26, 2026 down to `v1.0`) with 827 entries linked to individual add-ons. |

## 3. Visual UI Inspection Evidence (Real Dash SaaS Screenshots Reviewed)
Direct multimodal visual inspection of captured Dash SaaS `.webp` UI screenshots (`Recruitment Dashboard`, `AI Advisor Settings`, `Double Entry Ledger Summary`, `Manage Workflows`) confirmed:
- **Runtime Stack:** Laravel PHP modular monolith with Add-ons Manager and manual OS-level `php artisan` crontab jobs.
- **UI Shell:** Collapsible left sidebar with search input, separate Dashboard sub-entry per module (creating sidebar bloat at scale), breadcrumb header, language switcher, and profile/workspace menu.
- **Data Tables:** Server-paginated 10-per-page tables with explicit Search button click, Filters dropdown, sortable headers, and inline icon actions (lacking live debounced search, bulk operations, and inline drill-downs).
- **Workflow Engine:** Tabular condition/action rule rows without visual DAG builder, execution logs, or dry-run testing.

## 4. Full-Catalog Crawl Coverage & Limitations
- **Add-Ons Discovered & Crawled:** **328 / 328** (100% HTTP 200 on both product and documentation pages).
- **Images Cataloged:** **2683** product assets + **3279** documentation screenshots = **5962** total assets.
- **Changelog Cross-Referenced:** **327 / 328** (99.7%; only `Google Analytics` has no separate changelog line item, while its product `Published` and `Last Update` timestamps are preserved).
- **AI-Reviewed Enrichments Applied:** **328 / 328** add-ons individually reviewed for custom Function, Mermaid Flow, System Response Matrix, Visual UI Review, and Master HRMS Improvement Suggestions.
- **Limitations & Boundaries:** Live authenticated runtime behavior inside `dash-demo.workdo.io` (beyond public product pages, documentation guides, UI screenshots, and changelogs) was not mutated; undocumented backend SQL schemas and private PHP source files remain outside static web observation.
