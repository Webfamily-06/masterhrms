# API — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | API |
| **Full Marketplace Title** | API – Dash SaaS Add-On |
| **SEO Positioning Headline** | REST API Integration for Developer Application Access |
| **Slug / Product ID** | `api-dash-saas-add-on` (WP ID: `4537`) |
| **Primary Category** | Mobility (`mobility`) |
| **All Categories** | Mobility |
| **Catalog Popularity Rank** | #19 of 328 |
| **Price** | $89 |
| **Sales & Rating** | 178 sales · 4.9/5 (16 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 13 October 2023 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/api-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/api-workdo-dash-saas-add-on/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ApiDocsGenerator |
| **Captured Media Assets** | 6 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 20 Sections · 1626 Words |

---

## 2. Core Add-On Function

Exposes WorkDo Dash SaaS's headless REST API documentation portal and Postman-compatible developer explorer, enabling external mobile apps, third-party SaaS connectors, and custom enterprise integrations to read and write data across 14 core ERP modules. It centralizes endpoint URLs, Bearer token authentication flows, request headers, payload schemas, live example payloads, and standardized HTTP error contracts directly inside the tenant dashboard.

### Primary Roles & Actors
- **External / Internal Software Developer**
- **Systems Integration Architect**
- **Mobile App Build Engineer (Flutter Dash Apps)**
- **Platform Technical Administrator**

### Key Functional Capabilities
- Interactive in-dashboard API Docs Generator organized across 14 domain modules: Authentication, User Management, Warehouse, Product & Service, Purchase Invoice, Purchase Return, Sales Proposal, Sales Invoice, Sales Invoice Return, Account, Project, POS, CRM, and HRM
- Token-based Authentication API specification covering POST /api/login (`Accept: application/json`, email/password), Token Refresh for session continuity, and Logout session invalidation
- Standardized RESTful CRUD and workflow actions covering GET retrieval, POST creation/updates, DELETE removal, plus domain state transitions (Invoice Post, Return Approve/Complete, Proposal Convert)
- Comprehensive Account quick-list helper endpoints (client list, vendor list, GL Account list, revenue/expense categories) alongside deep ERP resource coverage (Chart of Accounts, Credit/Debit Notes, Pipelines/Leads/Deals, Tasks/Bugs/Milestones, Attendance/Leave/Payroll/Awards/Promotions/Resignations)
- Full Postman collection compatibility with copyable curl/JSON request examples and explicit error schemas (422 Unprocessable Content validation failures and 400 Unauthorized credential failures)

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM` · `POS` · `Project` · `Projects` · `Sales` · `Invoice` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

After installing the API add-on, technical admins or developers open the API Docs sidebar module inside WorkDo Dash SaaS. They begin with Introduction Management and Authentication Management to review the base URL structure, required `Accept: application/json` header, and POST `/api/login` payload to obtain a session access token (alongside token refresh and logout endpoints). Developers then browse any of the 14 categorized module sections—ranging from Warehouse transfers and Sales/Purchase Invoices & Returns to Account GL lists, Project tasks/bugs, POS orders, CRM pipelines, and HRM attendance/payroll/employee records—inspecting exact endpoint paths, HTTP verbs, required input parameters, and success/error response JSON structures. Teams import or mirror the endpoints directly into Postman for live workspace testing, and subsequently wire external integrations or WorkDo's Flutter Dash Mobile Apps to those endpoints.

```mermaid
flowchart TD
  A["Install API Add-On & Open API Docs Portal in Sidebar"] --> B["Review Introduction, Base URL & Common JSON Headers"]
  B --> C["Execute POST /api/login to Obtain Access Token"]
  C --> D{"Credentials & Payload Valid?"}
  D -->|"422 / 400 Error"| E["Return success:false with Validation or Auth Error"]
  D -->|"200 Authenticated"| F["Explore 14 Module API Specs & Test in Postman"]
  F --> G["Execute CRUD & Workflow Calls Across CRM, HRM, Account, Project, POS"]
  G --> H["Refresh Token for Continuity or Call Logout to Revoke Session"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| API Authentication Success | Developer sends POST /api/login with `Accept: application/json` and valid email/password credentials | Authenticates user against workspace credentials and mints a bearer access token bound to tenant and role permissions | Returns HTTP 200 JSON containing authentication token and user/workspace context for subsequent authorized requests |
| Validation & Credential Error Contracts | Client sends malformed parameters or wrong credentials to POST /api/login or a module endpoint | Runs request schema validation and credential verification middleware | Returns HTTP 422 Unprocessable Content (`success: false`, validation message) on schema errors or HTTP 400 Unauthorized (`success: false`) on invalid credentials |
| Module Documentation Browsing | Developer selects one of the 14 module tabs (e.g., HRM Management, Account Management, or Purchase Return Management) | Renders module-specific endpoint catalog including URLs, HTTP methods, headers, input parameter schemas, and sample responses | Displays copy-ready request/response specifications for list, create, detail, update, delete, and workflow actions (Approve, Complete, Post) |
| Transactional Workflow Endpoint Execution | External client invokes a state-changing endpoint such as Purchase Return Approve/Complete, Sales Invoice Post, or CRM Lead-to-Deal conversion via Postman or mobile app | Validates bearer token, enforces role ACL, executes transactional ERP domain logic, and serializes updated entity state | Returns real-time JSON response reflecting the updated invoice/return/deal state and persists changes across the web dashboard |


---

## 5. Changelog & Version History

- **Published:** 13 October 2023 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.8` | July 6th 2026 | Updated | Add-on : Api Docs Generator Updated |
| `v2.9` | October 12th 2023 | Added | Add-on : API Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Publish Auto-Generated OpenAPI 3.1 Specs, True REST Verbs (PUT/PATCH), & Proper HTTP Status Codes**
   Two notable API hygiene flaws stand out in the docs: (1) updates use `POST` instead of idempotent `PUT`/`PATCH`, and (2) invalid credentials return `400 Unauthorized` instead of standard `401 Unauthorized`. Emit a live machine-readable OpenAPI 3.1 (Swagger) JSON/YAML spec with interactive Try-It-Out console, one-click Postman Collection v2.1 download, standardized HTTP 401/403/404/429 semantics, cursor pagination, and idempotency keys on financial POST endpoints.

2. **[Security & Compliance] Introduce Scoped API Keys / OAuth 2.0 Client Credentials, Rate Limiting & API Audit Logs**
   Relying purely on interactive user email/password login (`POST /api/login`) forces integrations to embed real user passwords with overly broad permissions. Introduce per-tenant Personal Access Tokens and OAuth 2.0 Machine-to-Machine clients with fine-grained module scopes (e.g., `hrm:attendance:write`, `account:invoices:read`), per-key IP allowlists, rate-limit headers (`X-RateLimit-Remaining`), and token revocation logs.

3. **[Workflow & Automation] Add Outbound Signed Webhooks with Event Subscriptions & Delivery Replay**
   Polling GET endpoints wastes bandwidth and introduces sync lag for third-party integrations. Complement the REST API with HMAC-signed outbound webhooks covering all 14 modules (e.g., `employee.created`, `leave.approved`, `invoice.posted`) plus an Admin webhook delivery inspector with retry/replay.

4. **[Master HRMS Integration] Design an API-First Master HRMS Platform with SCIM 2.0 Provisioning & Payroll Integration Endpoints**
   In Master HRMS, elevate the API module from an $89 optional add-on into the foundational platform contract—including SCIM 2.0 (`/scim/v2/Users`, `/Groups`) for automated Okta/Entra/Google Workspace onboarding/offboarding, biometric hardware push endpoints, and certified accounting/payroll bank-file export APIs.
