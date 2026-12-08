# AI Assistant — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | AI Assistant |
| **Full Marketplace Title** | AI Assistant – Dash SaaS Add-On |
| **SEO Positioning Headline** | ERP AI Assistant Software for Business Task Automation |
| **Slug / Product ID** | `ai-assistant-dash-saas-add-on` (WP ID: `3177`) |
| **Primary Category** | AI (`ai`) |
| **All Categories** | AI |
| **Catalog Popularity Rank** | #25 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 158 sales · 4.9/5 (11 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 June 2023 |
| **Last Updated** | 13 August 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/ai-assistant-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/ai-assistant-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AIAssistant |
| **Captured Media Assets** | 7 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 855 Words |

---

## 2. Core Add-On Function

AI Assistant embeds contextual generative writing directly into everyday operational forms across 16+ WorkDo Dash SaaS modules via an injected 'Generate With AI' modal button. Rather than switching tabs to a separate writing tool, HR managers, recruiters, accountants, project managers, and sales reps can draft job postings, offer letter templates, training descriptions, leave approval/rejection responses, payslip notes, awards, contracts, and CRM emails in 15+ languages with one-click form population.

### Primary Roles & Actors
- **Company / AI Settings Administrator**
- **HR Manager & Recruiter (HRM, Recruitment, Training)**
- **Sales / CRM Representative**
- **Project & Operations Manager**
- **Accountant / Support Agent**

### Key Functional Capabilities
- Multi-provider AI Assistant Settings supporting OpenAI (GPT-4o, GPT-4-Turbo, GPT-3.5-Turbo), Claude/Anthropic, and Google Gemini with provider-adaptive models and masked show/hide API keys.
- Universal contextual UI injection placing a 'Generate With AI' trigger directly inside Create and Edit forms across 16+ supported modules (including HRM, Recruitment, Training, Performance, Rotas, SupportTicket, Account, Accounting, CMMS, Contract, Lead, ProductService, Sales, CRM, Project, Taskly, and Restaurant Menu).
- Granular HR-ready prompt hooks covering HRM (New Monthly Payslip, New Award, New Event, Leave Approve/Reject), Recruitment (Job Posting, Offer Letter Template), and Training (New Training).
- Unified 'Generate With AI' modal supporting 15+ languages, Creativity radio levels (Low/Medium/High), 1–5 result variations, and adjustable character length.
- Real-time preview and one-click insertion populating the selected variation straight into the active underlying form field.

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `Project` · `Taskly` · `Sales` · `Invoice` · `Contract` · `Workflow` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Company administrators first open AI Assistant Settings under the company settings panel, choose their AI Provider (OpenAI, Claude/Anthropic, or Gemini), pick a dynamically populated model, and store their API key securely. Once active, the platform automatically injects a 'Generate With AI' button into supported Create and Edit forms across 16+ enabled modules (such as Recruitment Job Postings/Offer Templates, HRM Leave Approvals/Awards/Payslips, Training creation, CRM Lead Emails, Contracts, and Projects). When a user clicks 'Generate With AI', a context-aware modal opens pre-aligned to that form's entity type; the user selects language (15+ options), creativity (Low/Medium/High), character length, and variation count (1–5), previews the generated copy, and inserts the winning draft directly into the target input field with a single click.

```mermaid
flowchart TD
  A["Admin Configures Provider (OpenAI/Claude/Gemini), Model & API Key"] --> B["Inject Generate With AI Button Across 16+ Module Forms"]
  B --> C["User Opens Create/Edit Form (e.g., Job Posting, Leave Decision, Training)"]
  C --> D["Click Generate With AI to Launch Context-Aware Modal"]
  D --> E["Select Language (15+), Creativity (Low/Med/High) & 1-5 Variations"]
  E --> F["Call Configured LLM API with Module-Specific Prompt Context"]
  F --> G["Preview Drafts & One-Click Populate Active Form Field"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Provider-Adaptive Settings Configuration | Admin selects OpenAI, Claude, Gemini, or Anthropic in AI Assistant Settings and enters API credentials. | Dynamically updates compatible model list and adapts API key validation/masking to the selected vendor. | Saves company credentials and activates 'Generate With AI' buttons across all installed compatible modules. |
| Contextual Form Modal Launch | Recruiter or HR manager clicks 'Generate With AI' inside a Job Posting, Offer Letter Template, Leave Approve/Reject, or New Training form. | Resolves the active module and entity hook (e.g., Recruitment -> Job Posting or HRM -> Leave Approve/Reject) to pre-load domain-appropriate prompt instructions. | Modal dialog opens over the active form without losing unsaved field inputs, displaying Language, Creativity, Variation count, and prompt context controls. |
| Multi-Variation Generation | User chooses Language, Creativity (Low/Medium/High), character length, and 1–5 variations, then clicks Generate. | Maps creativity tier to temperature parameter, invokes configured LLM endpoint, and parses returned variations. | Displays 1–5 selectable content previews inside the modal with copy/insert actions. |
| One-Click Form Population | User selects a preferred generated variation inside the modal. | Injects chosen text cleanly into the parent form's bound textarea/rich-text input and closes modal. | Active Create/Edit form field populates immediately ready for human review and standard form submission. |


---

## 5. Changelog & Version History

- **Published:** 26 June 2023 | **Last Updated:** 13 August 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in AI Assistant Add-on : AI Assistant Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : AI Assistant Updated |
| `v1.4` | Jul 11th 2023 | Added | Add-on : AI Assistant Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Read Live Sibling Form Fields Automatically for Truly Context-Aware HR Drafting**
   Upgrade the modal to read already-typed sibling fields on the active Master HRMS form (e.g., Job Title, Department, Min/Max Experience, Salary Band on a Job Posting, or Employee Name, Leave Type, Dates on Leave Approve/Reject) so users don't have to re-describe form context in the AI prompt.

2. **[Architecture & API] Consolidate Duplicate Claude/Anthropic Config & Share Central AI Key Vault**
   Deduplicate the 'Claude' vs. 'Anthropic' provider entries, unify API credentials with AI Document/Advisor/Image via one Tenant AI Gateway, and allow per-module prompt template customization by company admins.

3. **[Security & Compliance] HR Tone & Anti-Bias Guardrails Plus Audit Attribution Logs**
   Add automated inclusive-language and employment-law compliance checks when generating Job Postings, Offer Letters, or Disciplinary/Leave rejection responses, and log which user invoked AI on which module entity for usage accounting and compliance audits.

4. **[UX & UI] Inline Slash-Command Assistant & Text Transformation Actions**
   Complement the modal button with inline rich-text editor slash commands (`/ai`) and quick selection actions ('Fix Grammar', 'Make More Empathetic', 'Translate to Arabic/Spanish', 'Summarize into Bullet Points') for faster iterative editing.

5. **[Workflow & Automation] Expand Coverage to Performance Appraisals, Candidate Feedback & Support Replies**
   Extend prompt hooks beyond the documented 16 modules into Performance Conduct Review (synthesizing quarterly employee goals into balanced pros/cons drafts), Recruitment Interview Feedback summaries, and Zendesk/Support Ticket response drafting.
